// scripts/test_create.js
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User'); // User model ko import kar rahe hain

async function testInsert() {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('✓ Connection Successful!');
        console.log('Connected to Database:', mongoose.connection.name); // Yeh batayega DB ka naam kya hai

        const testUser = new User({
            name: "Test Member Bihar",
            email: "test_bihar@rmas.org",
            password: "TestPassword123",
            role: "state_president",
            level: "state",
            location: { state: "Bihar" },
            isActive: true
        });

        await testUser.save();
        console.log('✅ Success! Naya Test Member save ho gaya.');
        
        const allUsers = await User.find({});
        console.log('Database mein total users:', allUsers.length);
        
        process.exit(0);
    } catch (err) {
        console.error('❌ Error:', err.message);
        process.exit(1);
    }
}

testInsert();