# Add Photo URL Column to Users Table

The migration script failed because the Supabase service key is invalid. Please run the following SQL command manually in your Supabase SQL Editor:

```sql
ALTER TABLE users ADD COLUMN IF NOT EXISTS photo_url TEXT;
```

## Steps to Execute:

1. Go to your Supabase project dashboard
2. Navigate to the SQL Editor (under the "Database" section)
3. Copy and paste the above SQL command
4. Click "Run" to execute the command

## Verification:

After running the command, you can verify the column was added by running:

```sql
SELECT column_name 
FROM information_schema.columns 
WHERE table_name = 'users' AND column_name = 'photo_url';
```

This should return the photo_url column if it was successfully added.

## Note:

The photo_url column is already defined in the schema file (scripts/rmas_complete_schema.sql) and is being used correctly in the application code (routes/admin.js). This manual step is only needed to ensure the database structure matches the schema.