/**
 * Email Service using Nodemailer
 * Sends approval notifications with credentials
 */

const nodemailer = require('nodemailer');

// Create transporter
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

/**
 * Send membership approval email
 * @param {object} options - Email options
 * @param {string} options.email - Recipient email
 * @param {string} options.name - Recipient name
 * @param {string} options.password - Generated password
 * @param {string} options.team - Assigned team
 * @param {string} options.role - Assigned role
 * @param {string} options.level - Assigned level
 * @param {string} options.loginUrl - Login page URL
 */
async function sendApprovalEmail({ email, name, password, team, role, level, loginUrl = 'http://localhost:5000/login' }) {
    const teamNames = {
        'core': 'Core Committee',
        'mahila': 'Mahila (Women) Committee',
        'yuva': 'Yuva (Youth) Committee',
        'alpsankhyak': 'Alpsankhyak (Minority) Committee',
        'scst': 'SC/ST Committee'
    };

    const levelNames = {
        'state': 'State Level',
        'division': 'Division Level',
        'district': 'District Level',
        'block': 'Block Level',
        'panchayat': 'Panchayat Level',
        'ward': 'Ward Level'
    };

    const htmlContent = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>RMAS Membership Approved</title>
        <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #2b235f 0%, #d92523 100%); color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
            .content { background: #f9f9f9; padding: 20px; border: 1px solid #ddd; }
            .credentials { background: #fff; border: 2px dashed #2b235f; padding: 15px; margin: 15px 0; border-radius: 8px; }
            .credentials h3 { margin-top: 0; color: #2b235f; }
            .password { font-size: 24px; font-weight: bold; color: #d92523; letter-spacing: 2px; }
            .button { display: inline-block; background: #2b235f; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; margin-top: 15px; }
            .footer { text-align: center; padding: 20px; font-size: 12px; color: #666; }
            .highlight { background: #fff3cd; padding: 10px; border-radius: 5px; margin: 10px 0; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>🎉 Congratulations!</h1>
                <p>Rashtriya Manav Adhikar Sangathan</p>
            </div>
            <div class="content">
                <h2>Dear ${name},</h2>
                <p>We are pleased to inform you that your membership application has been <strong>approved</strong>!</p>
                
                <div class="credentials">
                    <h3>📋 Your Assigned Position:</h3>
                    <p><strong>Team:</strong> ${teamNames[team] || team}</p>
                    <p><strong>Role:</strong> ${role}</p>
                    <p><strong>Level:</strong> ${levelNames[level] || level}</p>
                </div>

                <div class="credentials">
                    <h3>🔐 Your Login Credentials:</h3>
                    <p><strong>Email:</strong> ${email}</p>
                    <p><strong>Password:</strong> <span class="password">${password}</span></p>
                </div>

                <div class="highlight">
                    <p>⚠️ <strong>Security Note:</strong> Please change your password after first login for security purposes.</p>
                </div>

                <p style="text-align: center;">
                    <a href="${loginUrl}" class="button">Login to Member Portal</a>
                </p>
            </div>
            <div class="footer">
                <p>This is an automated message from RMAS.</p>
                <p>© ${new Date().getFullYear()} Rashtriya Manav Adhikar Sangathan. All rights reserved.</p>
            </div>
        </div>
    </body>
    </html>
    `;

    const textContent = `
    🎉 Congratulations ${name}!

    Your membership application has been approved!

    ASSIGNED POSITION:
    - Team: ${teamNames[team]}
    - Role: ${role}
    - Level: ${levelNames[level]}

    LOGIN CREDENTIALS:
    - Email: ${email}
    - Password: ${password}

    Please login at: ${loginUrl}

    Note: Please change your password after first login for security purposes.

    © ${new Date().getFullYear()} Rashtriya Manav Adhikar Sangathan
    `;

    try {
        const mailOptions = {
            from: process.env.EMAIL_FROM || 'RMAS Administration <human2394right@gmail.com>',
            to: email,
            subject: '🎉 RMAS Membership Approved - Your Login Credentials',
            html: htmlContent,
            text: textContent
        };

        const info = await transporter.sendMail(mailOptions);
        console.log('✓ Approval email sent:', info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('✗ Error sending approval email:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Send rejection email
 */
async function sendRejectionEmail({ email, name, reason }) {
    const htmlContent = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>RMAS Application Status</title>
    </head>
    <body>
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: #d92523; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0;">
                <h1>RMAS Application Update</h1>
            </div>
            <div style="background: #f9f9f9; padding: 20px; border: 1px solid #ddd;">
                <h2>Dear ${name},</h2>
                <p>Thank you for your interest in joining Rashtriya Manav Adhikar Sangathan.</p>
                <p>After careful review, we regret to inform you that your application could not be approved at this time.</p>
                ${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ''}
                <p>If you have any questions or would like to resubmit your application, please contact us.</p>
                <p>Best regards,<br>RMAS Administration</p>
            </div>
            <div style="text-align: center; padding: 20px; font-size: 12px; color: #666;">
                <p>© ${new Date().getFullYear()} Rashtriya Manav Adhikar Sangathan</p>
            </div>
        </div>
    </body>
    </html>
    `;

    try {
        const mailOptions = {
            from: process.env.EMAIL_FROM || 'RMAS Administration <human2394right@gmail.com>',
            to: email,
            subject: 'RMAS Application Update',
            html: htmlContent
        };

        const info = await transporter.sendMail(mailOptions);
        console.log('✓ Rejection email sent:', info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('✗ Error sending rejection email:', error);
        return { success: false, error: error.message };
    }
}

module.exports = {
    sendApprovalEmail,
    sendRejectionEmail
};
