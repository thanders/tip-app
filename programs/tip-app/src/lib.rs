use anchor_lang::prelude::*;
// NEW IMPORTS FOR SPL TOKEN SUPPORT
use anchor_spl::token::{self, Token, TokenAccount, Transfer as SplTransfer}; 

// 1. Program ID - This will be updated automatically on 'anchor build'
declare_id!("9a5aUL4Vk3jGbwBJ6q9pZXh8LEh1itWCPh1jGS46jA5W");

#[program]
pub mod tip_app {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        msg!("Greetings from: {:?}", ctx.program_id);
        Ok(())
    }
    
    // Instruction: Handles transferring SPL Tokens (stablecoins, etc.)
    // RENAMED CONTEXT STRUCT HERE ⬇️
    pub fn tip_with_stablecoin(ctx: Context<TipAccounts>, amount: u64) -> Result<()> {
        
        // 1. Custom Error Validation
        require!(amount > 0, TipAppError::TipAmountIsZero);
        
        // 2. Cross-Program Invocation (CPI) to the SPL Token Program
        
        // 2a. Define the accounts for the SPL Transfer instruction
        let cpi_accounts = SplTransfer {
            from: ctx.accounts.sender_token_account.to_account_info(),
            to: ctx.accounts.receiver_token_account.to_account_info(),
            // Authority is now ctx.accounts.owner
            authority: ctx.accounts.owner.to_account_info(), 
        };

        // 2b. Create the CPI context
        let cpi_program = ctx.accounts.token_program.to_account_info();
        let cpi_context = CpiContext::new(cpi_program, cpi_accounts);
        
        // 2c. Invoke the transfer instruction
        token::transfer(cpi_context, amount)?;

        msg!("Successfully tipped {} tokens.", amount);

        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize {}

/// Account Context for the tip_with_stablecoin instruction (for SPL tokens)
// RENAMED CONTEXT STRUCT HERE ⬇️
#[derive(Accounts)]
pub struct TipAccounts<'info> {
    /// The owner/authority of the sender's token account. 
    /// This account must be the signer authorizing the transfer.
    pub owner: Signer<'info>,

    /// The sender's token account (ATA) holding the tokens to be transferred.
    /// The `has_one = owner` constraint verifies the signer's authority.
    #[account(mut, has_one = owner)] 
    pub sender_token_account: Account<'info, TokenAccount>,

    /// The receiver's token account (ATA).
    #[account(mut)]
    pub receiver_token_account: Account<'info, TokenAccount>,

    /// The SPL Token Program ID.
    #[account(address = token::ID)]
    pub token_program: Program<'info, Token>,
}

// 4. Custom Error Definition
#[error_code]
pub enum TipAppError {
    #[msg("The tip amount must be greater than zero.")]
    TipAmountIsZero,
}