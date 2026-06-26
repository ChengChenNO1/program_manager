export interface MailerSettings {
  provider: 'smtp' | 'third-party';
  host: string;
  port: number;
  fromEmail: string;
  configured: boolean;
}

export const defaultMailerSettings: MailerSettings = {
  provider: 'smtp',
  host: '',
  port: 587,
  fromEmail: '',
  configured: false
};
