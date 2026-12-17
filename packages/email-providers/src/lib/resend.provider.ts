import { Resend } from 'resend';
import { Webhook } from 'svix';
export type ResendConfig = {
  apiKey: string;
};
export class ResendService {
  private resend;
  constructor(private config: ResendConfig) {
    this.resend = new Resend(this.config.apiKey);
  }
  async sendMail({
    from,
    to,
    subject,
    html,
  }: {
    to: string;
    from: string;
    subject: string;
    html: string;
  }) {
    const mailOptions = {
      from,
      to,
      subject,
      html,
    };
    const { data, error } = await this.resend.emails.send(mailOptions);

    if (error) {
      throw new Error(error.message || 'Failed to send email via Resend');
    }
    return {
      ...data,
      messageId: data?.id ?? null,
    };
  }
  async verify(email: string) {
    const { data, error } = await this.resend.emails.send({
      from: 'onboarding@resend.dev',
      to: email,
      subject: 'Health Check',
      html: 'OK',
    });
    if (error) {
      throw new Error(error.message);
    }
    return data;
  }
  static async verifyWebhook(
    payload: string,
    secret: string,
    headers: {
      'svix-id': string;
      'svix-timestamp': string;
      'svix-signature': string;
    },
  ) {
    const wh = new Webhook(secret);
    return wh.verify(payload, headers);
  }
  async getEmailDetails(messageId: string) {
    const emailData = await this.resend.emails.receiving.get(messageId);
    if (emailData.error) {
      throw new Error(
        emailData.error.message || 'Failed to fetch email details from Resend',
      );
    }
    const data = {
      html: emailData.data?.html,
      attachments: emailData.data?.attachments,
      text: emailData.data?.text,
      replyTo: emailData.data?.reply_to,
      headers: emailData.data?.headers ?? null,
      messageId: emailData.data?.message_id ?? null,
    };
    return data;
  }
}
