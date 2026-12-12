import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;
  private readonly fromAddress: string;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('SMTP_HOST', 'localhost');
    const port = Number(this.configService.get<string>('SMTP_PORT', '1025'));
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');
    const secure = this.configService.get<string>('SMTP_SECURE', 'false') === 'true';

    this.fromAddress = this.configService.get<string>(
      'EMAIL_FROM',
      'no-reply@vertexdistributors.local',
    );

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: user && pass ? { user, pass } : undefined,
    });
  }

  async sendPasswordResetEmail(
    toEmail: string,
    employeeName: string,
    resetUrl: string,
    expiryMinutes: number,
  ): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: `"Vertex Distributors ERP" <${this.fromAddress}>`,
        to: toEmail,
        subject: 'Reset your Vertex Distributors ERP password',
        text: [
          `Hello ${employeeName},`,
          '',
          'We received a request to reset your Vertex Distributors ERP password.',
          `Open the link below within ${expiryMinutes} minutes to set a new password:`,
          resetUrl,
          '',
          'If you did not request this, you can safely ignore this email.',
        ].join('\n'),
        html: `
          <div style="font-family: Inter, Arial, sans-serif; max-width: 520px; margin: 0 auto; color: #172033;">
            <h2 style="color: #101D35;">Vertex Distributors ERP</h2>
            <p>Hello ${employeeName},</p>
            <p>We received a request to reset your password. This link is valid for <strong>${expiryMinutes} minutes</strong> and can only be used once.</p>
            <p style="margin: 24px 0;">
              <a href="${resetUrl}" style="background-color: #2563EB; color: #FFFFFF; padding: 12px 20px; text-decoration: none; border-radius: 6px; font-weight: 600;">
                Reset Password
              </a>
            </p>
            <p style="font-size: 13px; color: #64748B;">If you did not request a password reset, please ignore this email.</p>
          </div>
        `,
      });
      this.logger.log(`Password reset email queued for ${toEmail}`);
    } catch (error) {
      this.logger.error('Failed to send password reset email', error instanceof Error ? error.stack : undefined);
      throw error;
    }
  }
}
