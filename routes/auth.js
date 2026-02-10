const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const supabase = require('../lib/supabase');

// GET /login - Render login page
router.get('/login', (req, res) => {
  res.render('login', {
    title: 'RMAS - Login',
    error: req.session.error || null,
    layout: false
  });
  if (req.session.error) {
    delete req.session.error;
  }
});

// POST /login - Authenticate user with Supabase
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    console.log('=== LOGIN DEBUG ===');
    console.log('Email received:', email);

    // Validate input
    if (!email || !password) {
      console.log('Missing email or password');
      req.session.error = 'Email and password are required';
      return res.redirect('/login');
    }

    // Fetch user from Supabase 'users' table
    console.log('Querying Supabase...');
    const { data: users, error } = await supabase
      .from('users')
      .select('id, name, email, password, role, level, team, state, division, district, block')
      .eq('email', email)
      .limit(1);

    console.log('Supabase response:');
    console.log('  - Error:', error ? error.message : 'None');
    console.log('  - Users found:', users ? users.length : 0);

    if (error) {
      console.error('Supabase error:', error);
      req.session.error = 'Database error. Please try again.';
      return res.redirect('/login');
    }

    if (!users || users.length === 0) {
      console.log('No user found with email:', email);
      req.session.error = 'Invalid email or password';
      return res.redirect('/login');
    }

    const user = users[0];
    console.log('User found:');
    console.log('  - ID:', user.id);
    console.log('  - Name:', user.name);
    console.log('  - Email:', user.email);
    console.log('  - Role:', user.role);
    console.log('  - Level:', user.level);
    console.log('  - Team:', user.team);
    console.log('  - Area:', user.division ? user.division + '/' + user.district + '/' + user.block : 'N/A');
    console.log('  - Password hash:', user.password.substring(0, 20) + '...');

    // Verify password with bcrypt
    console.log('Comparing password...');
    const isPasswordMatch = await bcrypt.compare(password, user.password);
    console.log('Password match result:', isPasswordMatch);

    if (!isPasswordMatch) {
      req.session.error = 'Invalid email or password';
      return res.redirect('/login');
    }

    // Store user data in session including area information
    req.session.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      level: user.level,
      team: user.team,
      // Area information for hierarchical visibility
      state: user.state,
      division: user.division,
      district: user.district,
      block: user.block,
      area: {
        state: user.state,
        division: user.division,
        district: user.district,
        block: user.block
      }
    };

    console.log('✓ Login successful!');
    console.log('=== END LOGIN DEBUG ===\n');

    // Redirect to dashboard
    res.redirect('/admin/dashboard');
  } catch (error) {
    console.error('Login error:', error);
    req.session.error = 'An error occurred during login. Please try again.';
    res.redirect('/login');
  }
});

// GET /logout - Destroy session
router.get('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error('Logout error:', err);
      return res.status(500).send('Error during logout');
    }
    console.log('✓ User logged out');
    res.redirect('/login');
  });
});

module.exports = router;
