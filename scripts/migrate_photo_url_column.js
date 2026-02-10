/**
 * Migration Script: Add photo_url column to users table
 * Run this script to update the database schema if the column is missing
 * 
 * Usage: node scripts/migrate_photo_url_column.js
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
    console.log('Starting migration: Adding photo_url column to users table\n');

    try {
        // Check if photo_url column exists
        const { error: checkError } = await supabase
            .from('users')
            .select('photo_url')
            .limit(1);

        if (checkError && checkError.message.includes('photo_url')) {
            console.log('photo_url column missing, adding it...');

            // Add photo_url column
            const { error: alterError } = await supabase.rpc('execute_sql', {
                sql: 'ALTER TABLE users ADD COLUMN IF NOT EXISTS photo_url TEXT;'
            });

            if (alterError) {
                // Try alternative approach using raw query
                console.log('Trying alternative approach...');

                // For Supabase, we need to use the SQL editor or run via edge function
                console.log('\n=== MANUAL MIGRATION REQUIRED ===');
                console.log('Please run the following SQL in your Supabase SQL Editor:\n');
                console.log('-- Add photo_url column to users table');
                console.log('ALTER TABLE users ADD COLUMN IF NOT EXISTS photo_url TEXT;');
                console.log('');
            }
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
        console.log('\nNote: If column is still missing, please run the SQL commands manually in Supabase SQL Editor');

    } catch (error) {
        console.error('Migration error:', error);
        process.exit(1);
    }
}

migrate();