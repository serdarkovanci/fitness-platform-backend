import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private resend: Resend;
  private fromAddress: string;
  private appName: string;
  private appUrl: string;

  constructor(private config: ConfigService) {
    this.resend = new Resend(config.get('RESEND_API_KEY'));
    this.fromAddress = config.get('FROM_EMAIL', 'noreply@fitnessplatform.com');
    this.appName = config.get('APP_NAME', 'FitnessPlatform');
    this.appUrl = config.get('FRONTEND_URL', 'http://localhost:3001');
  }

  private async send(to: string, subject: string, html: string) {
    try {
      const { data, error } = await this.resend.emails.send({
        from: `${this.appName} <${this.fromAddress}>`,
        to,
        subject,
        html,
      });

      if (error) {
        this.logger.error(`Email send failed to ${to}: ${error.message}`);
        return false;
      }

      this.logger.log(`Email sent to ${to}: ${subject} [id: ${data?.id}]`);
      return true;
    } catch (err) {
      this.logger.error(`Email exception to ${to}:`, err);
      return false;
    }
  }

  async sendWelcomeEmail(to: string, firstName: string, verificationToken: string) {
    const verifyUrl = `${this.appUrl}/verify-email?token=${verificationToken}`;
    const html = this.baseTemplate(`
      <h2>Hoş geldin, ${firstName}! 🎉</h2>
      <p>${this.appName} ailesine katıldığın için teşekkürler.</p>
      <p>Hesabını aktifleştirmek için aşağıdaki butona tıkla:</p>
      <a href="${verifyUrl}" class="btn">E-postamı Doğrula</a>
      <p style="margin-top:24px;font-size:14px;color:#6b7280;">
        Bu buton çalışmıyorsa şu linki kopyalayıp tarayıcına yapıştır:<br/>
        <a href="${verifyUrl}">${verifyUrl}</a>
      </p>
      <p style="font-size:14px;color:#6b7280;">Link 24 saat geçerlidir.</p>
    `);
    return this.send(to, `${this.appName}'e Hoş Geldin!`, html);
  }

  async sendEmailVerification(to: string, firstName: string, verificationToken: string) {
    const verifyUrl = `${this.appUrl}/verify-email?token=${verificationToken}`;
    const html = this.baseTemplate(`
      <h2>E-posta Doğrulama</h2>
      <p>Merhaba ${firstName},</p>
      <p>E-posta adresini doğrulamak için aşağıdaki butona tıkla:</p>
      <a href="${verifyUrl}" class="btn">E-postamı Doğrula</a>
      <p style="margin-top:24px;font-size:14px;color:#6b7280;">Link 24 saat geçerlidir.</p>
    `);
    return this.send(to, 'E-postanı Doğrula', html);
  }

  async sendPasswordReset(to: string, firstName: string, resetToken: string) {
    const resetUrl = `${this.appUrl}/reset-password?token=${resetToken}`;
    const html = this.baseTemplate(`
      <h2>Şifre Sıfırlama</h2>
      <p>Merhaba ${firstName},</p>
      <p>Şifreni sıfırlamak için aşağıdaki butona tıkla. Bu isteği sen yapmadıysan bu e-postayı dikkate alma.</p>
      <a href="${resetUrl}" class="btn">Şifremi Sıfırla</a>
      <p style="margin-top:24px;font-size:14px;color:#6b7280;">Link 1 saat geçerlidir.</p>
    `);
    return this.send(to, 'Şifre Sıfırlama Talebi', html);
  }

  async sendOrderConfirmation(
    to: string,
    firstName: string,
    orderNumber: string,
    orderId: string,
    items: Array<{ name: string; quantity: number; price: number }>,
    total: number,
  ) {
    const orderUrl = `${this.appUrl}/orders/${orderId}`;
    const itemRows = items
      .map(
        (item) => `
        <tr>
          <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;">${item.name}</td>
          <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:center;">${item.quantity}</td>
          <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:right;">₺${item.price.toFixed(2)}</td>
        </tr>
      `,
      )
      .join('');

    const html = this.baseTemplate(`
      <h2>Siparişin Alındı! 🛍️</h2>
      <p>Merhaba ${firstName},</p>
      <p>Siparişin başarıyla oluşturuldu. Sipariş numaranız: <strong>${orderNumber}</strong></p>
      <table style="width:100%;border-collapse:collapse;margin:20px 0;">
        <thead>
          <tr style="background:#f3f4f6;">
            <th style="padding:8px;text-align:left;">Ürün</th>
            <th style="padding:8px;text-align:center;">Adet</th>
            <th style="padding:8px;text-align:right;">Fiyat</th>
          </tr>
        </thead>
        <tbody>${itemRows}</tbody>
        <tfoot>
          <tr>
            <td colspan="2" style="padding:12px 0;font-weight:bold;">Toplam</td>
            <td style="padding:12px 0;font-weight:bold;text-align:right;">₺${total.toFixed(2)}</td>
          </tr>
        </tfoot>
      </table>
      <a href="${orderUrl}" class="btn">Siparişimi Görüntüle</a>
    `);
    return this.send(to, `Sipariş Onayı - ${orderNumber}`, html);
  }

  async sendDownloadReady(to: string, firstName: string, productName: string, downloadUrl: string) {
    const html = this.baseTemplate(`
      <h2>İndirmen Hazır! 📥</h2>
      <p>Merhaba ${firstName},</p>
      <p><strong>${productName}</strong> satın aldığın için teşekkürler. İndirme linkin hazır:</p>
      <a href="${downloadUrl}" class="btn">İndir</a>
      <p style="margin-top:24px;font-size:14px;color:#6b7280;">
        Link 1 yıl geçerlidir ve sınırlı indirme hakkı içerebilir.
      </p>
    `);
    return this.send(to, `${productName} - İndirme Hazır`, html);
  }

  async sendCourseEnrollment(to: string, firstName: string, courseName: string, courseUrl: string) {
    const html = this.baseTemplate(`
      <h2>Kursa Kaydoldun! 🎓</h2>
      <p>Merhaba ${firstName},</p>
      <p><strong>${courseName}</strong> kursuna başarıyla kaydoldun. Hemen öğrenmeye başla:</p>
      <a href="${courseUrl}" class="btn">Kursa Git</a>
    `);
    return this.send(to, `${courseName} - Kayıt Onayı`, html);
  }

  async sendNewsletterCampaign(
    to: string,
    subject: string,
    htmlContent: string,
    unsubscribeToken: string,
  ) {
    const unsubscribeUrl = `${this.appUrl}/unsubscribe?token=${unsubscribeToken}`;
    const html = this.baseTemplate(
      htmlContent +
        `<p style="margin-top:32px;font-size:12px;color:#9ca3af;text-align:center;">
          <a href="${unsubscribeUrl}" style="color:#9ca3af;">Aboneliği iptal et</a>
        </p>`,
    );
    return this.send(to, subject, html);
  }

  private baseTemplate(content: string): string {
    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { margin:0; padding:0; background:#f9fafb; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; }
    .container { max-width:600px; margin:40px auto; background:#fff; border-radius:12px; overflow:hidden; box-shadow:0 1px 3px rgba(0,0,0,.1); }
    .header { background:linear-gradient(135deg,#1a1a2e 0%,#16213e 100%); padding:32px; text-align:center; }
    .header-logo { color:#f97316; font-size:24px; font-weight:800; letter-spacing:-0.5px; text-decoration:none; }
    .body { padding:40px 32px; }
    h2 { margin:0 0 16px; color:#111827; font-size:22px; }
    p { margin:0 0 16px; color:#374151; line-height:1.6; }
    .btn { display:inline-block; margin:8px 0; padding:14px 28px; background:#f97316; color:#fff!important; text-decoration:none; border-radius:8px; font-weight:600; font-size:15px; }
    .footer { background:#f3f4f6; padding:24px 32px; text-align:center; font-size:13px; color:#9ca3af; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <a href="${this.appUrl}" class="header-logo">${this.appName}</a>
    </div>
    <div class="body">${content}</div>
    <div class="footer">
      <p>© ${new Date().getFullYear()} ${this.appName}. Tüm hakları saklıdır.</p>
      <p><a href="${this.appUrl}" style="color:#9ca3af;">${this.appUrl}</a></p>
    </div>
  </div>
</body>
</html>`;
  }
}
