/**
 * Migration Script: Add approved_by and approved_at columns to users table
 * Run this script to update the database schema if the columns are missing
 * 
 * Usage: node scripts/migrate_approved_columns.js
 */

const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('Error: SUPABASE_URL and SUPABASE_SERVICE_KEY (or SUPABASE_ANON_KEY) must be set in .env');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function migrate() {
    console.log('Starting migration: Adding approved_by and approved_at columns to users table\n');

    try {
        // Check if approved_by column exists
        const { error: checkError } = await supabase
            .from('users')
            .select('approved_by')
            .limit(1);

        if (checkError && checkError.message.includes('approved_by')) {
            console.log('approved_by column missing, adding it...');
            
            // Add approved_by column
            const { error: alterError1 } = await supabase.rpc('execute_sql', {
                sql: 'ALTER TABLE users ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES users(id);'
            });

            if (alterError1) {
                // Try alternative approach using raw query
                console.log('Trying alternative approach...');
                
                // For Supabase, we need to use the SQL editor or run via edge function
                console.log('\n=== MANUAL MIGRATION REQUIRED ===');
                console.log('Please run the following SQL in your Supabase SQL Editor:\n');
                console.log('-- Add approved_by column to users table');
                console.log('ALTER TABLE users ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES users(id);');
                console.log('');
                console.log('-- Add approved_at column to users table');
                console.log('ALTER TABLE users ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;');
                console.log('');
                console.log('-- Add approved_at column to applications table');
                console.log('ALTER TABLE applications ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;');
                console.log('');
            }
        }

        // Also check applications table for approved_at
        const { error: appCheckError } = await supabase
            .from('applications')
            .select('approved_at')
            .limit(1);

        if (appCheckError && appCheckError.message.includes('approved_at')) {
            console.log('approved_at column missing in applications table');
            console.log('\n=== MANUAL MIGRATION REQUIRED ===');
            console.log('Please run the following SQL in your Supabase SQL Editor:\n');
            console.log('-- Add approved_at column to applications table');
            console.log('ALTER TABLE applications ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;');
            console.log('');
        }

        // Try a simple query to test connection
        const { error: testError } = await supabase
            .from('users')
            .select('id')
            .limit(1);

        if (testError) {
            console.error('Connection test failed:', testError.message);
        } else {
            console.log('Database connection successful');
        }

        console.log('\nMigration script completed');
        console.log('\nNote: If columns are still missing, please run the SQL commands manually in Supabase SQL Editor');

    } catch (error) {
        console.error('Migration error:', error);
        process.exit(1);
    }
}

migrate();
