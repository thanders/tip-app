# 🚀 [Project Name]: Solana Gratuity Protocol

This repository contains the Anchor program (smart contract) for **[Project Name]**, a Solana-based protocol designed for fast, low-cost gratuity distribution to content creators, service workers, and digital professionals.

Built using the **Anchor** framework for security and efficiency.

## 🛠️ Prerequisites

Before you begin, ensure you have the following tools installed and configured:

| Tool | Verification Command | Installation Guide |
| :--- | :--- | :--- |
| **Rust** | `rustc --version` | [rustup.rs](https://www.rust-lang.org/tools/install) |
| **Solana CLI** | `solana --version` | [Solana Docs](https://docs.solana.com/cli/install-update) |
| **Node.js/Yarn** | `node -v` / `yarn -v` | (Needed for tests) |
| **Anchor CLI** | `anchor --version` | (Install via AVM) |

### Anchor Version Check

To ensure you are using the correct version of Anchor, run:

```bash
anchor --version

If you installed via AVM (recommended), you can switch to the latest version using:
```
avm install latest
avm use latest
```

⚙️ Project Setup

Clone the Repository:

git clone [Your Repository URL]
cd [project-name]

💻 Essential Anchor CLI Commands

| Command | Description |
|-----------------|-----------------|
| anchor build  | Value for Row 1 |
| anchor test  | Value for Row 2 |
| anchor deploy | Value for Row 2 |
| anchor clean | Value for Row 2 |
| anchor keys | Value for Row 2 |


🎯 Program Core: Stablecoin Tipping Logic

The protocol's core is the tip_with_stablecoin instruction, located in programs/tip-app/src/lib.rs. This instruction securely facilitates the transfer of SPL Tokens (e.g., stablecoins) between a sender and a receiver on Solana.

1. Cross-Program Invocation (CPI)
The actual movement of tokens is executed via a Cross-Program Invocation (CPI) to the official SPL Token Program. Our Anchor program serves only as a secure intermediary, checking permissions before instructing the authoritative SPL Token Program to execute the Transfer instruction. This design leverages the proven security and audits of the native token program.

2. Security and Account Constraints
The program enforces strict validation on the accounts passed into the TipToken context to prevent unauthorized transfers and ensure data integrity.

3. Error Handling
The program includes custom error handling:

TipAmountIsZero: Thrown if the user attempts to send an amount of zero.

All other critical errors, such as Insufficient Token Funds, are automatically handled and returned by the underlying SPL Token Program during the CPI call, providing robust, built-in security.