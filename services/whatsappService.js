import { env, isTest } from '../config/env.js';

const adminDigits = () => (env.ADMIN_WHATSAPP || '').replace(/\D/g, '');

const fmtDate = (d) =>
  new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

// Sends an instant WhatsApp alert to the admin when configured via CallMeBot or Meta Cloud API.
// Never throws so a messaging failure never breaks a customer's form submission.
async function sendWhatsApp({ text, templateParams }) {
  if (isTest) return false;
  const to = adminDigits();
  if (!to) return false;

  try {
    if (env.WHATSAPP_CLOUD_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID) {
      const useTemplate = Boolean(env.WHATSAPP_TEMPLATE_NAME && templateParams?.length);
      const body = useTemplate
        ? {
            messaging_product: 'whatsapp',
            to,
            type: 'template',
            template: {
              name: env.WHATSAPP_TEMPLATE_NAME,
              language: { code: env.WHATSAPP_TEMPLATE_LANG },
              components: [
                {
                  type: 'body',
                  parameters: templateParams.map((p) => ({
                    type: 'text',
                    text: String(p || '-').slice(0, 1024),
                  })),
                },
              ],
            },
          }
        : {
            messaging_product: 'whatsapp',
            to,
            type: 'text',
            text: { body: text },
          };

      const res = await fetch(
        `https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.WHATSAPP_CLOUD_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        }
      );
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(`Cloud API ${res.status}: ${errBody}`);
      }
      return true;
    }

    if (env.CALLMEBOT_API_KEY) {
      const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(to)}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(env.CALLMEBOT_API_KEY)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`CallMeBot ${res.status}`);
      return true;
    }

    return false;
  } catch (err) {
    console.error('[whatsapp] failed:', err.message);
    return false;
  }
}

export const sendAdminWhatsApp = (booking) => {
  const details = `${fmtDate(booking.travelDate)}, ${booking.numberOfPeople} traveller(s)${
    booking.otherRequirements ? ` — ${booking.otherRequirements}` : ''
  }`;
  const lines = [
    '*New Tour Enquiry — Royal Horizon*',
    `Tour: ${booking.tourName}`,
    `Client: ${booking.fullName}`,
    `Phone: ${booking.phone || '-'}`,
    `Email: ${booking.email}`,
    `Travel Date: ${fmtDate(booking.travelDate)}`,
    `Travellers: ${booking.numberOfPeople}`,
    booking.otherRequirements ? `Notes: ${booking.otherRequirements}` : null,
  ].filter(Boolean);

  return sendWhatsApp({
    text: lines.join('\n'),
    templateParams: [
      booking.tourName,
      booking.fullName,
      `${booking.phone || '-'} (${booking.email})`,
      details,
    ],
  });
};

export const sendContactWhatsApp = (contact) => {
  const lines = [
    '*New Contact Message — Royal Horizon*',
    `Name: ${contact.name}`,
    `Phone: ${contact.phone || '-'}`,
    `Email: ${contact.email}`,
    `Message: ${contact.message}`,
  ];

  return sendWhatsApp({
    text: lines.join('\n'),
    templateParams: [
      'Contact Form Message',
      contact.name,
      `${contact.phone || '-'} (${contact.email})`,
      contact.message,
    ],
  });
};
