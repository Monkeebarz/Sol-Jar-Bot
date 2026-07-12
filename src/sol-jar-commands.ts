import { Interaction, EmbedBuilder, ApplicationCommandOptionType, Client } from 'discord.js';
import { Connection } from '@solana/web3.js';
import mysql from 'mysql2/promise';

const SOLANA_RPC_URL = "https://api.mainnet-beta.solana.com";
const SOL_PRICE = 72.50;

const DB_CONFIG = {
    host: "localhost",
    user: "jar_user",
    password: "password",
    database: "sol_jar_bot"
};

const connection = new Connection(SOLANA_RPC_URL);

interface SolJar {
    jar_id: number;
    jar_name: string;
    jar_address: string;
    goal_usd: number;
    channel_id: number | null;
    creator_id: number;
    created_at: Date;
}

// ============================================================================
// DATABASE INITIALIZATION
// ============================================================================

export async function initDB(): Promise<void> {
    const mysqlConn = await mysql.createConnection(DB_CONFIG);

    await mysqlConn.query(`
        CREATE TABLE IF NOT EXISTS users (
            user_id BIGINT PRIMARY KEY,
            username VARCHAR(50) NOT NULL,
            wallet_address VARCHAR(88) UNIQUE NOT NULL,
            linked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await mysqlConn.query(`
        CREATE TABLE IF NOT EXISTS soljars (
            jar_id INT AUTO_INCREMENT PRIMARY KEY,
            jar_name VARCHAR(100) UNIQUE NOT NULL,
            jar_address VARCHAR(88) NOT NULL,
            goal_usd DECIMAL(18, 2) NOT NULL,
            channel_id BIGINT,
            creator_id BIGINT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await mysqlConn.query(`
        CREATE TABLE IF NOT EXISTS donations (
            donation_id INT AUTO_INCREMENT PRIMARY KEY,
            jar_id INT REFERENCES soljars(jar_id),
            donor_id BIGINT NOT NULL,
            donor_username VARCHAR(50) NOT NULL,
            amount_usd DECIMAL(18, 2) NOT NULL,
            amount_sol DECIMAL(18, 9) NOT NULL,
            tx_signature VARCHAR(88),
            donated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await mysqlConn.end();
}

// ============================================================================
// DATABASE FUNCTIONS
// ============================================================================

export async function linkWallet(userId: string, username: string, walletAddress: string): Promise<void> {
    const mysqlConn = await mysql.createConnection(DB_CONFIG);
    await mysqlConn.query(
        `INSERT INTO users (user_id, username, wallet_address) VALUES (?, ?, ?)`,
        [userId, username, walletAddress]
    );
    await mysqlConn.end();
}

export async function getUserWallet(userId: string): Promise<string | null> {
    const mysqlConn = await mysql.createConnection(DB_CONFIG);
    const [result] = await mysqlConn.query(
        `SELECT wallet_address FROM users WHERE user_id = ?`,
        [userId]
    );
    await mysqlConn.end();
    return (result as any)[0] ? (result as any)[0].wallet_address : null;
}

export async function createSolJar(
    jarName: string,
    jarAddress: string,
    goalUsd: number,
    channelId: string | null,
    creatorId: string
): Promise<void> {
    const mysqlConn = await mysql.createConnection(DB_CONFIG);
    await mysqlConn.query(
        `INSERT INTO soljars (jar_name, jar_address, goal_usd, channel_id, creator_id) VALUES (?, ?, ?, ?, ?)`,
        [jarName, jarAddress, goalUsd, channelId, creatorId]
    );
    await mysqlConn.end();
}

export async function getSolJar(jarName: string): Promise<SolJar | null> {
    const mysqlConn = await mysql.createConnection(DB_CONFIG);
    const [result] = await mysqlConn.query(
        `SELECT * FROM soljars WHERE jar_name = ?`,
        [jarName]
    );
    await mysqlConn.end();
    return (result as any)[0] || null;
}

export async function getUserIdByWallet(walletAddress: string): Promise<[string, string] | null> {
    const mysqlConn = await mysql.createConnection(DB_CONFIG);
    const [result] = await mysqlConn.query(
        `SELECT user_id, username FROM users WHERE wallet_address = ?`,
        [walletAddress]
    );
    await mysqlConn.end();
    return (result as any)[0] ? [(result as any)[0].user_id, (result as any)[0].username] : null;
}

export async function addDonation(
    jarId: number,
    donorId: string,
    donorUsername: string,
    amountUsd: number,
    amountSol: number
): Promise<void> {
    const mysqlConn = await mysql.createConnection(DB_CONFIG);
    await mysqlConn.query(
        `INSERT INTO donations (jar_id, donor_id, donor_username, amount_usd, amount_sol) VALUES (?, ?, ?, ?, ?)`,
        [jarId, donorId, donorUsername, amountUsd, amountSol]
    );
    await mysqlConn.end();
}

export async function confirmDonation(txSignature: string): Promise<void> {
    const mysqlConn = await mysql.createConnection(DB_CONFIG);
    await mysqlConn.query(
        `UPDATE donations SET tx_signature = ? WHERE tx_signature IS NULL AND donated_at > NOW() - INTERVAL 1 HOUR`,
        [txSignature]
    );
    await mysqlConn.end();
}

export async function getJarTotal(jarId: number): Promise<[number, number]> {
    const mysqlConn = await mysql.createConnection(DB_CONFIG);
    const [result] = await mysqlConn.query(
        `SELECT SUM(amount_sol) as total_sol, SUM(amount_usd) as total_usd FROM donations WHERE jar_id = ?`,
        [jarId]
    );
    await mysqlConn.end();
    const totalSol = (result as any)[0]?.total_sol || 0;
    const totalUsd = (result as any)[0]?.total_usd || 0;
    return [totalSol, totalUsd];
}

export async function getSolJarById(jarId: number): Promise<SolJar | null> {
    const mysqlConn = await mysql.createConnection(DB_CONFIG);
    const [result] = await mysqlConn.query(
        `SELECT * FROM soljars WHERE jar_id = ?`,
        [jarId]
    );
    await mysqlConn.end();
    return (result as any)[0] || null;
}

// ============================================================================
// COMMAND DEFINITIONS
// ============================================================================

export const solJarCommands = [
    {
        name: 'create_sol_jar',
        description: '🫙 Create a new SOL jar for trip',
        options: [
            {
                name: 'jar_name',
                type: ApplicationCommandOptionType.String,
                description: 'Name of the SOL jar',
                required: true
            },
            {
                name: 'jar_address',
                type: ApplicationCommandOptionType.String,
                description: 'Solana wallet address',
                required: true
            },
            {
                name: 'goal_usd',
                type: ApplicationCommandOptionType.Number,
                description: 'Goal amount in USD',
                required: true
            },
            {
                name: 'channel_id',
                type: ApplicationCommandOptionType.String,
                description: 'Designated channel ID (optional)',
                required: false
            }
        ]
    },
    {
        name: 'link_soladdress',
        description: '🫙 Link your Solana wallet address',
        options: [
            {
                name: 'sol_address',
                type: ApplicationCommandOptionType.String,
                description: 'Your Solana address',
                required: true
            }
        ]
    },
    {
        name: 'confirm',
        description: '🫙 Confirm your donation transaction',
        options: [
            {
                name: 'transaction_id',
                type: ApplicationCommandOptionType.String,
                description: 'Transaction ID',
                required: true
            }
        ]
    },
    {
        name: 'sol_jar_balance',
        description: '🫙 Check SOL jar balance',
        options: [
            {
                name: 'jar_name',
                type: ApplicationCommandOptionType.String,
                description: 'Name of SOL jar',
                required: true
            }
        ]
    }
];

// ============================================================================
// COMMAND HANDLER
// ============================================================================

export async function handleSolJarCommands(interaction: Interaction): Promise<void> {
    if (!interaction.isCommand()) return;

    const { commandName, user, options } = interaction;

    // /create_sol_jar command
    if (commandName === 'create_sol_jar') {
        const jarName = options.getString('jar_name', true);
        const jarAddress = options.getString('jar_address', true);
        const goalUsd = options.getNumber('goal_usd', true);
        const channelId = options.getString('channel_id');

        // Solana addresses are 32-44 characters, base58 encoded
        if (jarAddress.length < 32 || jarAddress.length > 44) {
            await interaction.reply("❌ Invalid Solana address! Must be 32-44 characters.");
            return;
        }

        await createSolJar(jarName, jarAddress, goalUsd, channelId, user.id);

        const embed = new EmbedBuilder()
            .setTitle("✅ SOL JAR 🫙 Created!")
            .setDescription(`Successfully created SOL jar: **${jarName}**`)
            .setColor(0x00FF00)
            .addFields(
                { name: "Jar Name", value: jarName, inline: false },
                { name: "Jar Address", value: jarAddress, inline: false },
                { name: "Goal", value: `$${goalUsd} USD`, inline: false },
                { name: "How to Donate", value: `1. Link wallet: /link_soladdress\n2. Send SOL to jar address\n3. Confirm: /confirm TRANSACTION_ID`, inline: false }
            )
            .setFooter({ text: "🫙 Users can now donate to this SOL jar!" });

        await interaction.reply({ embeds: [embed] });
    }

    // /link_soladdress command
    if (commandName === 'link_soladdress') {
        const solAddress = options.getString('sol_address', true);

        if (solAddress.length < 32 || solAddress.length > 44) {
            await interaction.reply("❌ Invalid Solana address! Must be 32-44 characters.");
            return;
        }

        try {
            await linkWallet(user.id, user.username, solAddress);

            const embed = new EmbedBuilder()
                .setTitle("✅ SOL JAR 🫙 Wallet Linked!")
                .setDescription("You have successfully linked your SOL jar tip address!")
                .setColor(0x00FF00)
                .addFields(
                    { name: "Your Address", value: solAddress, inline: false },
                    { name: "Security", value: "⚠️ Your PRIVATE KEY is NOT stored!", inline: false },
                    { name: "How to Donate", value: `1. Send SOL to jar address\n2. Copy transaction ID\n3. Confirm: /confirm TRANSACTION_ID`, inline: false }
                )
                .setFooter({ text: "🫙 You can now donate to SOL jars!" });

            await interaction.reply({ embeds: [embed] });
        } catch (error: any) {
            if (error.code === 'ER_DUP_ENTRY') {
                await interaction.reply("❌ This wallet address is already linked to an account!");
            } else {
                await interaction.reply("❌ Failed to link wallet. Please try again.");
                console.error("[SOL Jar] Error linking wallet:", error);
            }
        }
    }

    // /confirm command
    if (commandName === 'confirm') {
        const transactionId = options.getString('transaction_id', true);

        await interaction.deferReply();

        try {
            const txDetails = await connection.getParsedTransaction(transactionId, {
                maxSupportedTransactionVersion: 0
            });

            if (!txDetails) {
                await interaction.editReply("❌ Transaction not found! Make sure the transaction ID is correct and confirmed on-chain.");
                return;
            }

            // Get sender wallet from transaction
            const senderWallet = txDetails.transaction.message.accountKeys[0].pubkey.toBase58();

            // Calculate SOL amount from pre/post balances
            const preBalance = txDetails.meta?.preBalances?.[0] || 0;
            const postBalance = txDetails.meta?.postBalances?.[0] || 0;
            const amountLamports = preBalance - postBalance - (txDetails.meta?.fee || 0);
            const amountSol = amountLamports / 1e9;
            const amountUsd = amountSol * SOL_PRICE;

            // Look up donor by wallet
            const donorInfo = await getUserIdByWallet(senderWallet);

            if (!donorInfo) {
                await interaction.editReply("❌ Wallet not linked! Use /link_soladdress first to link your Solana wallet.");
                return;
            }

            const [donorId, donorName] = donorInfo;

            // Find the most recent jar that received this transaction
            // Check which jar address matches the recipient
            const recipientWallet = txDetails.transaction.message.accountKeys[1].pubkey.toBase58();

            const mysqlConn = await mysql.createConnection(DB_CONFIG);
            const [jarResult] = await mysqlConn.query(
                `SELECT * FROM soljars WHERE jar_address = ?`,
                [recipientWallet]
            );
            await mysqlConn.end();

            const jar = (jarResult as any)[0] as SolJar | undefined;

            if (!jar) {
                await interaction.editReply("❌ No SOL jar found for the recipient address in this transaction.");
                return;
            }

            // Record the donation
            await addDonation(jar.jar_id, donorId, donorName, amountUsd, amountSol);
            await confirmDonation(transactionId);

            // Get updated totals
            const [totalSol, totalUsd] = await getJarTotal(jar.jar_id);
            const percentage = (totalUsd / jar.goal_usd) * 100;
            const remainingUsd = jar.goal_usd - totalUsd;

            // Build progress bar
            const filledBlocks = Math.min(Math.floor(percentage / 10), 10);
            const emptyBlocks = 10 - filledBlocks;
            const percentageMeter = "🟩".repeat(filledBlocks) + "🟦".repeat(emptyBlocks);

            const currentDate = new Date().toLocaleString("en-US", {
                month: "numeric",
                day: "numeric",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                hour12: true
            });

            const embed = new EmbedBuilder()
                .setTitle("🎉 SOL JAR 🫙 Tip Confirmed!")
                .setDescription(`**${donorName}** tipped **${amountSol.toFixed(4)} SOL ($${amountUsd.toFixed(2)} USD)** to **${jar.jar_name}**`)
                .setColor(0x00FF00)
                .addFields(
                    { name: "Total Balance", value: `${Number(totalSol).toFixed(4)} SOL ($${Number(totalUsd).toFixed(2)} USD)`, inline: true },
                    { name: "Date", value: currentDate, inline: true },
                    { name: "Goal Progress", value: `${percentage.toFixed(1)}% filled`, inline: true },
                    { name: "Amount Left", value: `$${remainingUsd.toFixed(2)} USD`, inline: false },
                    { name: "Transaction ID", value: transactionId, inline: false },
                    { name: "Percentage Meter", value: `${percentageMeter} (${percentage.toFixed(1)}%)`, inline: false }
                )
                .setFooter({ text: "✅ Thank you for supporting the trip!" })
                .setTimestamp();

            await interaction.editReply({ embeds: [embed] });

        } catch (error: any) {
            console.error("[SOL Jar] Error confirming transaction:", error);
            await interaction.editReply(`❌ Failed to verify transaction: ${error.message || 'Unknown error'}`);
        }
    }

    // /sol_jar_balance command
    if (commandName === 'sol_jar_balance') {
        const jarName = options.getString('jar_name', true);

        try {
            const jar = await getSolJar(jarName);

            if (!jar) {
                await interaction.reply(`❌ SOL jar "${jarName}" not found!`);
                return;
            }

            const [totalSol, totalUsd] = await getJarTotal(jar.jar_id);
            const percentage = jar.goal_usd > 0 ? (totalUsd / jar.goal_usd) * 100 : 0;
            const remainingUsd = jar.goal_usd - totalUsd;

            // Build progress bar
            const filledBlocks = Math.min(Math.floor(percentage / 10), 10);
            const emptyBlocks = 10 - filledBlocks;
            const percentageMeter = "🟩".repeat(filledBlocks) + "🟦".repeat(emptyBlocks);

            const embed = new EmbedBuilder()
                .setTitle(`🫙 SOL JAR: ${jar.jar_name}`)
                .setDescription(`Current balance and progress toward goal`)
                .setColor(0x9945FF)
                .addFields(
                    { name: "Jar Address", value: jar.jar_address, inline: false },
                    { name: "Balance", value: `${Number(totalSol).toFixed(4)} SOL ($${Number(totalUsd).toFixed(2)} USD)`, inline: true },
                    { name: "Goal", value: `$${jar.goal_usd} USD`, inline: true },
                    { name: "Remaining", value: `$${remainingUsd.toFixed(2)} USD`, inline: true },
                    { name: "Progress", value: `${percentageMeter} (${percentage.toFixed(1)}%)`, inline: false },
                    { name: "How to Donate", value: `1. Link wallet: /link_soladdress\n2. Send SOL to: ${jar.jar_address}\n3. Confirm: /confirm TRANSACTION_ID`, inline: false }
                )
                .setFooter({ text: "🫙 Every SOL counts!" })
                .setTimestamp();

            await interaction.reply({ embeds: [embed] });

        } catch (error: any) {
            console.error("[SOL Jar] Error checking balance:", error);
            await interaction.reply(`❌ Failed to check jar balance: ${error.message || 'Unknown error'}`);
        }
    }
}
