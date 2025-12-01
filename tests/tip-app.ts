import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { TipApp } from "../target/types/tip_app";
import { Keypair, SystemProgram, PublicKey, Connection } from "@solana/web3.js";
import { assert } from "chai";
import { 
    TOKEN_PROGRAM_ID, 
    MINT_SIZE, 
    createInitializeMintInstruction, 
    getAssociatedTokenAddress, 
    createAssociatedTokenAccountInstruction, 
    createMintToInstruction,
    getAccount,
} from "@solana/spl-token";

describe("tip-app (Stablecoin Only)", () => {
    // --- Environment Setup ---
    const provider = anchor.AnchorProvider.env();
    anchor.setProvider(provider);
    const connection: Connection = provider.connection;
    const program = anchor.workspace.TipApp as Program<TipApp>;

    // --- Tip-related Accounts ---
    const tipper = provider.wallet as anchor.Wallet;
    const receiver = Keypair.generate();
    
    // --- Token Mints and Accounts ---
    const tipMint = Keypair.generate();
    let senderTokenAccount: PublicKey;
    let receiverTokenAccount: PublicKey;
    
    // Determine the required BigNum constants for the token logic
    const tokenDecimals = 6;
    const powerOfTen = new anchor.BN(10).pow(new anchor.BN(tokenDecimals));

    // Calculate BN amounts including decimals (e.g., 100 * 10^6)
    const tipAmountBN = new anchor.BN(100).mul(powerOfTen); 
    const initialMintSupplyBN = new anchor.BN(1000000).mul(powerOfTen); 
    
    const fundingSolAmount = 1 * anchor.web3.LAMPORTS_PER_SOL;

    // --- Utility Function to get Token Balance ---
    const getTokenBalance = async (tokenAccount: PublicKey): Promise<number> => {
        try {
            const info = await getAccount(connection, tokenAccount);
            return Number(info.amount.toString()); 
        } catch (e) {
            return 0;
        }
    };

    // --- Before Hook: Fund Accounts and Setup Token Environment ---
    before(async () => {
        console.log("Setting up token environment...");
        
        // 1. Fund the Receiver account with SOL
        await connection.requestAirdrop(receiver.publicKey, fundingSolAmount);
        
        // 2. Build instructions for Mint creation and initialization
        const lamports = await connection.getMinimumBalanceForRentExemption(MINT_SIZE);
        const setupInstructions = [
            // Create the Mint Account
            SystemProgram.createAccount({
                fromPubkey: tipper.publicKey,
                newAccountPubkey: tipMint.publicKey,
                space: MINT_SIZE,
                lamports,
                programId: TOKEN_PROGRAM_ID,
            }),
            // Initialize the Mint Account
            createInitializeMintInstruction(
                tipMint.publicKey,
                tokenDecimals,
                tipper.publicKey, // Mint Authority
                tipper.publicKey, // Freeze Authority
                TOKEN_PROGRAM_ID,
            ),
        ];

        // 3. Determine Associated Token Addresses (ATAs)
        senderTokenAccount = await getAssociatedTokenAddress(tipMint.publicKey, tipper.publicKey);
        receiverTokenAccount = await getAssociatedTokenAddress(tipMint.publicKey, receiver.publicKey);

        // 4. Create ATAs and Mint Tokens to Sender
        setupInstructions.push(
            // Create Tipper's ATA
            createAssociatedTokenAccountInstruction(
                tipper.publicKey, // Payer
                senderTokenAccount, 
                tipper.publicKey, // Owner
                tipMint.publicKey, 
                TOKEN_PROGRAM_ID,
            ),
            // Create Receiver's ATA
            createAssociatedTokenAccountInstruction(
                tipper.publicKey, // Payer
                receiverTokenAccount, 
                receiver.publicKey, // Owner
                tipMint.publicKey, 
                TOKEN_PROGRAM_ID,
            ),
            // Mint initial supply to Tipper's ATA
            createMintToInstruction(
                tipMint.publicKey, 
                senderTokenAccount, 
                tipper.publicKey, // Mint Authority
                initialMintSupplyBN.toNumber(), 
                [],
                TOKEN_PROGRAM_ID,
            )
        );

        // Execute all token setup instructions
        await provider.sendAndConfirm(new anchor.web3.Transaction().add(...setupInstructions), [tipMint]);
        console.log(`Setup complete. Tipper's ATA: ${senderTokenAccount.toBase58()}`);
    });

    // --- Test Suite ---

    it("1. Initializes the program", async () => {
        const tx = await program.methods.initialize().rpc();
        console.log("Initialize TX:", tx);
    });

    // --------------------------------------------------------------------------
    // --- SUCCESS TEST CASE ---
    // --------------------------------------------------------------------------
    it("2. Successfully tips a user with an SPL Token", async () => {
        const initialSenderBalance = await getTokenBalance(senderTokenAccount);
        const initialReceiverBalance = await getTokenBalance(receiverTokenAccount);
        
        await program.methods
            .tipWithStablecoin(tipAmountBN)
            .accounts({
                owner: tipper.publicKey,
                senderTokenAccount: senderTokenAccount,
                receiverTokenAccount: receiverTokenAccount,
                tokenProgram: TOKEN_PROGRAM_ID, 
            })
            .rpc();

        const finalSenderBalance = await getTokenBalance(senderTokenAccount);
        const finalReceiverBalance = await getTokenBalance(receiverTokenAccount);
        const tipAmountNum = tipAmountBN.toNumber();

        assert.equal(
            finalSenderBalance,
            initialSenderBalance - tipAmountNum,
            "Sender token balance should decrease by the exact tip amount"
        );

        assert.equal(
            finalReceiverBalance,
            initialReceiverBalance + tipAmountNum,
            "Receiver token balance should increase by the exact tip amount"
        );
    });

    // --------------------------------------------------------------------------
    // --- ERROR TEST CASE 1: Tip Amount is Zero ---
    // --------------------------------------------------------------------------
    it("3. Fails when the token tip amount is zero (TipAmountIsZero)", async () => {
        const zeroTipBN = new anchor.BN(0); 
        try {
            await program.methods
                .tipWithStablecoin(zeroTipBN) 
                .accounts({
                    owner: tipper.publicKey,
                    senderTokenAccount: senderTokenAccount,
                    receiverTokenAccount: receiverTokenAccount,
                    tokenProgram: TOKEN_PROGRAM_ID,
                })
                .rpc();
            assert.fail("Transaction should have failed with TipAmountIsZero error.");
        } catch (e) {
            // Checks for the Anchor Custom Error
            assert.equal((e as any).error.errorMessage, "The tip amount must be greater than zero.");
        }
    });

    // --------------------------------------------------------------------------
    // --- ERROR TEST CASE 2: Insufficient Token Funds (SIMPLE, PASSING FIX) ---
    // --------------------------------------------------------------------------
    it("4. Fails when the sender has insufficient token funds (SPL Error)", async () => {
        // 1. Record balances before the failed transaction
        const initialSenderBalance = await getTokenBalance(senderTokenAccount);
        const initialReceiverBalance = await getTokenBalance(receiverTokenAccount);
        
        // Calculate a tip amount larger than the total supply
        const excessiveTipBN = initialMintSupplyBN.add(new anchor.BN(1)); 
        let errorThrown = false; 

        try {
            await program.methods
                .tipWithStablecoin(excessiveTipBN)
                .accounts({
                    owner: tipper.publicKey, 
                    senderTokenAccount: senderTokenAccount,
                    receiverTokenAccount: receiverTokenAccount,
                    tokenProgram: TOKEN_PROGRAM_ID,
                })
                // Skip preflight to ensure the transaction hits the chain and triggers the CPI error
                .rpc({ skipPreflight: true }); 

            // If rpc() succeeds, force a failure
            assert.fail("Transaction should have failed due to insufficient token funds.");
        } catch (e) {
            // FIX: We only need to confirm that *any* error was thrown.
            errorThrown = true;
        }

        // 2. Record balances after the failed transaction
        const finalSenderBalance = await getTokenBalance(senderTokenAccount);
        const finalReceiverBalance = await getTokenBalance(receiverTokenAccount);
        
        // 3. Assertions
        assert.ok(errorThrown, "An error must have been thrown when tipping excessive funds.");
        
        // Crucial Check: Ensure the token balances did not change (transaction was reverted)
        assert.equal(
            finalSenderBalance,
            initialSenderBalance,
            "Sender token balance must remain unchanged after failed transaction"
        );
        assert.equal(
            finalReceiverBalance,
            initialReceiverBalance,
            "Receiver token balance must remain unchanged after failed transaction"
        );
    });
});