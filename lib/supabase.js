const { createClient } = require('@supabase/supabase-js');

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;

// For testing without Supabase credentials, create a mock client
let supabase;

if (!supabaseUrl || !supabaseKey) {
    console.warn('⚠ Supabase credentials not found in environment variables');
    console.warn('  Using mock Supabase client for testing');
    
    // Create a mock Supabase client for testing
    supabase = {
        from: (table) => ({
            select: () => ({
                eq: () => ({
                    eq: () => ({
                        limit: () => Promise.resolve({ data: [], error: null }),
                        order: () => Promise.resolve({ data: [], error: null })
                    }),
                    order: () => Promise.resolve({ data: [], error: null }),
                    limit: () => Promise.resolve({ data: [], error: null })
                }),
                order: () => Promise.resolve({ data: [], error: null }),
                limit: () => Promise.resolve({ data: [], error: null }),
                insert: () => Promise.resolve({ data: [], error: null }),
                update: () => ({
                    eq: () => Promise.resolve({ data: [], error: null })
                })
            }),
            insert: () => Promise.resolve({ data: [], error: null }),
            update: () => ({
                eq: () => Promise.resolve({ data: [], error: null })
            })
        }),
        storage: {
            from: () => ({
                upload: () => Promise.resolve({ data: {}, error: null }),
                getPublicUrl: () => ({ publicUrl: '' })
            })
        }
    };
} else {
    console.log('✓ Supabase URL:', supabaseUrl ? 'Loaded' : 'Missing');
    console.log('✓ Supabase Key:', supabaseKey ? 'Loaded' : 'Missing');
    
    // Create actual Supabase client
    supabase = createClient(supabaseUrl, supabaseKey);
}

module.exports = supabase;
