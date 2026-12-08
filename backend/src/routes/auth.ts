import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { Router, Request, Response } from 'express';
import User, { IUser } from '../models/User';
import { createAuthToken, requireAuth } from '../middleware/auth';

const router = Router();

const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const hashResetToken = (token: string) =>
  crypto.createHash('sha256').update(token).digest('hex');

const createPasswordResetTransport = () => {
  if (!process.env.SMTP_HOST) return null;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        }
      : undefined
  });
};

const publicUser = (user: IUser) => ({
  id: String(user._id),
  email: user.email,
  role: user.role,
  displayName: user.displayName
});

router.post('/register', async (req: Request, res: Response) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const displayName = typeof req.body.displayName === 'string' ? req.body.displayName.trim() : undefined;

    if (!isValidEmail(email)) return res.status(400).json({ error: 'A valid email is required' });
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });

    const existingUser = await User.findOne({ email }).select('+passwordHash');
    if (existingUser) return res.status(409).json({ error: 'An account with this email already exists' });

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ email, passwordHash, displayName });
    const token = createAuthToken(user.id, user.role);

    return res.status(201).json({ token, user: publicUser(user) });
  } catch (error) {
    console.error('Registration error:', error);
    return res.status(500).json({ error: 'Unable to create account' });
  }
});

router.post('/login', async (req: Request, res: Response) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const user = await User.findOne({ email }).select('+passwordHash');
    const passwordMatches = user ? await bcrypt.compare(password, user.passwordHash) : false;

    if (!user || !passwordMatches) return res.status(401).json({ error: 'Invalid email or password' });

    const token = createAuthToken(user.id, user.role);
    return res.json({ token, user: publicUser(user) });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Unable to log in' });
  }
});

router.post('/forgot-password', async (req: Request, res: Response) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!isValidEmail(email)) return res.status(400).json({ error: 'A valid email is required' });

  try {
    const user = await User.findOne({ email });
    if (user) {
      const transport = createPasswordResetTransport();
      if (!transport) {
        return res.status(503).json({ error: 'Password reset email is not configured' });
      }

      const resetToken = crypto.randomBytes(32).toString('hex');
      const ttlMinutes = Math.min(
        Math.max(Number.parseInt(process.env.PASSWORD_RESET_TOKEN_TTL_MINUTES || '30', 10) || 30, 5),
        120
      );
      user.resetPasswordTokenHash = hashResetToken(resetToken);
      user.resetPasswordExpires = new Date(Date.now() + ttlMinutes * 60 * 1000);
      await user.save();

      const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');
      const resetUrl = `${frontendUrl}/?resetToken=${encodeURIComponent(resetToken)}`;
      await transport.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: user.email,
        subject: 'Reset your BlueGuard password',
        text: `Use this link to reset your BlueGuard password: ${resetUrl}\n\nThis link expires in ${ttlMinutes} minutes.`,
        html: `
          <div style="font-family:Arial,sans-serif;color:#15313b">
            <h2>BlueGuard password reset</h2>
            <p>Use the secure link below to choose a new password.</p>
            <p><a href="${resetUrl}" style="display:inline-block;padding:12px 18px;background:#08759c;color:#fff;text-decoration:none;border-radius:8px">Reset password</a></p>
            <p>This link expires in ${ttlMinutes} minutes.</p>
          </div>
        `
      });
    }

    return res.json({ message: 'If an account exists for that email, a password reset link has been sent.' });
  } catch (error) {
    console.error('Password reset request error:', error);
    return res.status(500).json({ error: 'Unable to send the password reset email' });
  }
});

router.post('/reset-password', async (req: Request, res: Response) => {
  const token = typeof req.body.token === 'string' ? req.body.token.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!token) return res.status(400).json({ error: 'Reset token is required' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });

  try {
    const tokenHash = hashResetToken(token);
    const user = await User.findOne({
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpires: { $gt: new Date() }
    }).select('+passwordHash +resetPasswordTokenHash +resetPasswordExpires');
    if (!user) return res.status(400).json({ error: 'Reset link is invalid or has expired' });

    user.passwordHash = await bcrypt.hash(password, 12);
    user.resetPasswordTokenHash = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();
    return res.json({ message: 'Password reset successfully. You can now sign in.' });
  } catch (error) {
    console.error('Password reset error:', error);
    return res.status(500).json({ error: 'Unable to reset password' });
  }
});

router.get('/me', requireAuth, async (_req: Request, res: Response) => {
  try {
    const user = await User.findById(res.locals.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.json({ user: publicUser(user) });
  } catch (error) {
    console.error('Profile error:', error);
    return res.status(500).json({ error: 'Unable to load profile' });
  }
});

router.patch('/profile', requireAuth, async (req: Request, res: Response) => {
  try {
    const user = await User.findById(res.locals.userId).select('+passwordHash');
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (typeof req.body.displayName === 'string') {
      const displayName = req.body.displayName.trim();
      if (displayName.length > 100) {
        return res.status(400).json({ error: 'Name must be 100 characters or fewer' });
      }
      user.displayName = displayName || undefined;
    }

    if (typeof req.body.email === 'string') {
      const email = req.body.email.trim().toLowerCase();
      if (!isValidEmail(email)) return res.status(400).json({ error: 'A valid email is required' });
      if (email !== user.email) {
        const existing = await User.findOne({ email });
        if (existing) return res.status(409).json({ error: 'That email is already in use' });
        user.email = email;
      }
    }

    if (typeof req.body.password === 'string') {
      const password = req.body.password;
      if (password.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
      }
      user.passwordHash = await bcrypt.hash(password, 12);
    }

    await user.save();
    return res.json({ user: publicUser(user) });
  } catch (error) {
    console.error('Profile update error:', error);
    return res.status(500).json({ error: 'Unable to update profile' });
  }
});

export default router;
