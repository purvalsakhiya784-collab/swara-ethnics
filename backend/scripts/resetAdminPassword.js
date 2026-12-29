require('dotenv').config();
const readline = require('readline');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');

const promptHidden = (question) =>
  new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });

    const originalWrite = rl._writeToOutput;
    rl._writeToOutput = function (stringToWrite) {
      if (rl.stdoutMuted) {
        if (stringToWrite === '\r\n' || stringToWrite === '\n') {
          rl.output.write('\n');
        }
      } else {
        originalWrite.call(rl, stringToWrite);
      }
    };

    rl.stdoutMuted = false;
    rl.question(question, (answer) => {
      rl.stdoutMuted = false;
      rl.close();
      resolve(answer);
    });
    rl.stdoutMuted = true;
  });

const run = async () => {
  await connectDB();

  const emailArg = process.argv.find((a) => a.startsWith('--email='));
  const targetEmail = emailArg ? emailArg.slice('--email='.length).toLowerCase().trim() : null;

  const query = targetEmail ? { email: targetEmail, role: 'admin' } : { role: 'admin' };
  const admin = await User.findOne(query);

  if (!admin) {
    console.error('No existing admin account found. Aborting without creating a new admin.');
    await disconnectDB();
    process.exit(1);
  }

  console.log(`Target admin account: ${admin.name} <${admin.email}> (role=${admin.role}, isActive=${admin.isActive !== false})`);

  let newPassword = process.env.ADMIN_NEW_PASSWORD || '';
  if (!newPassword) {
    newPassword = await promptHidden('Enter new admin password (min 6 chars): ');
    const confirmPassword = await promptHidden('Confirm new admin password: ');
    if (newPassword !== confirmPassword) {
      console.error('Passwords do not match. No changes made.');
      await disconnectDB();
      process.exit(1);
    }
  }

  if (String(newPassword).length < 6) {
    console.error('Password must be at least 6 characters. No changes made.');
    await disconnectDB();
    process.exit(1);
  }

  admin.password = newPassword;
  await admin.save();

  const verifiedAdmin = await User.findById(admin._id).select('+password');
  const passwordMatches = await verifiedAdmin.matchPassword(newPassword);
  newPassword = '';

  if (!passwordMatches) {
    console.error('Password verification check failed after save.');
    await disconnectDB();
    process.exit(1);
  }

  console.log(`Admin password updated and verified for ${verifiedAdmin.email}.`);
  await disconnectDB();
};

run().catch(async (err) => {
  console.error('Admin password reset failed:', err.message);
  await disconnectDB().catch(() => {});
  process.exit(1);
});
