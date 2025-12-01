use anchor_lang::prelude::*;

declare_id!("9a5aUL4Vk3jGbwBJ6q9pZXh8LEh1itWCPh1jGS46jA5W");

#[program]
pub mod tip_app {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        msg!("Greetings from: {:?}", ctx.program_id);
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize {}
