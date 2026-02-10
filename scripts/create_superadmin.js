// Script to create a superadmin user in Supabase
// Usage: node scripts/create_superadmin.js

require('dotenv').config();
const bcrypt = require('bcryptjs');
const supabase = require('../lib/supabase');

async function createSuperadmin() {
  const email = process.env.SUPERADMIN_EMAIL || 'human2394right@gmail.com';
  const password = process.env.SUPERADMIN_PASS || 'Masum@2006';
  const name = process.env.SUPERADMIN_NAME || 'Chief Admin';

  console.log('=== Creating Superadmin ===');
  console.log('Email:', email);
  console.log('Name:', name);
  console.log('');

  try {
    // Hash the password
    console.log('Hashing password...');
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    console.log('Password hashed successfully');
    console.log('');

    // Check if user already exists
    console.log('Checking for existing user...');
    const { data: existingUsers, error: checkError } = await supabase
      .from('users')
      .select('id, email')
      .eq('email', email);

    if (checkError) {
      console.error('Error checking for existing user:', checkError);
      throw checkError;
    }

    console.log('Existing users found:', existingUsers ? existingUsers.length : 0);

    if (existingUsers && existingUsers.length > 0) {
      console.log('User already exists. Updating password...');
      console.log('User ID:', existingUsers[0].id);

      // Update existing user
      const { data: updateData, error: updateError } = await supabase
        .from('users')
        .update({
          name: name,
          password: hashedPassword,
          role: 'superadmin',
          level: 'super'
        })
        .eq('email', email)
        .select();

      if (updateError) {
        console.error('Error updating user:', updateError);
        throw updateError;
      }

      console.log('');
      console.log('✓ Superadmin updated successfully!');
      console.log('Updated user:', updateData[0]);
    } else {
      console.log('Creating new user...');

      // Insert new user
      const { data: insertData, error: insertError } = await supabase
        .from('users')
        .insert({
          name: name,
          email: email,
          password: hashedPassword,
          role: 'superadmin',
          level: 'super'
        })
        .select();

      if (insertError) {
        console.error('Error inserting user:', insertError);
        throw insertError;
      }

      console.log('');
      console.log('✓ Superadmin created successfully!');
      console.log('New user ID:', insertData[0].id);
    }

    console.log('');
    console.log('=== Superadmin Details ===');
    console.log('Email:', email);
    console.log('Password:', password);
    console.log('');
    console.log('You can now login with these credentials.');

  } catch (error) {
    console.error('');
    console.error('Error:', error.message);
    process.exit(1);
  }
}

createSuperadmin();
