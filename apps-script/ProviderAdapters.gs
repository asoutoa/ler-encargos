/**
 * Isolated Apps Script V8 provider adapters. No callable trigger, no defaults
 * and no access to a service unless the configured channel is enabled.
 */
function lerCreateProviderSender_(config, services) {
  function validConfigText(value, re) {
    return typeof value === "string" && re.test(value);
  }
  function emailAddress(value) {
    return validConfigText(value, /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i)
      && value.length <= 254;
  }
  return function send(delivery) {
    if (!config || config.enabled !== true || !services || !delivery ||
        !validConfigText(delivery.code, /^[A-Z0-9][A-Z0-9-]{2,39}$/i) ||
        !["Pedido", "Recibido"].includes(delivery.state)) return false;
    if (delivery.channel === "email") {
      const c = config.email;
      if (!c || c.enabled !== true || !emailAddress(c.from) ||
          !emailAddress(delivery.address) || typeof delivery.text !== "string" || !delivery.text.trim() ||
          typeof services.email !== "function" || typeof services.effectiveEmail !== "function") return false;
      const title = delivery.state === "Pedido" ? "Hemos pedido tu libro" : "Tu encargo está listo para recoger";
      try {
        const effective = services.effectiveEmail();
        if (!emailAddress(effective) || effective.toLowerCase() !== c.from.toLowerCase()) return false;
        services.email({to: delivery.address, subject: title + " · Ler Librerías", body: delivery.text, name: "Ler Librerías"});
        return true;
      } catch {
        return false;
      }
    }
    if (delivery.channel === "whatsapp") {
      const c = config.whatsapp;
      if (!c || c.enabled !== true ||
          !validConfigText(c.apiVersion, /^v[1-9]\d?\.\d+$/) ||
          !validConfigText(c.phoneNumberId, /^\d{6,32}$/) ||
          !validConfigText(c.accessToken, /^[^\s\r\n]+$/) ||
          !c.templates || !validConfigText(c.templates[delivery.state], /^[a-z0-9_]{1,128}$/) ||
          !validConfigText(delivery.address, /^\+[1-9]\d{7,14}$/) || typeof services.fetch !== "function") return false;
      const payload = {
        messaging_product: "whatsapp",
        to: delivery.address.slice(1),
        type: "template",
        template: {
          name: c.templates[delivery.state],
          language: {code: "es"},
          components: [{type: "body", parameters: [{type: "text", text: delivery.code}]}],
        },
      };
      try {
        const response = services.fetch("https://graph.facebook.com/" + c.apiVersion + "/" + c.phoneNumberId + "/messages", {
          method: "post",
          contentType: "application/json",
          headers: {Authorization: "Bearer " + c.accessToken},
          payload: JSON.stringify(payload),
          followRedirects: false,
          muteHttpExceptions: true,
        });
        if (response.getResponseCode() !== 200) return false;
        const body = JSON.parse(response.getContentText());
        return typeof body?.messages?.[0]?.id === "string" && body.messages[0].id.startsWith("wamid.");
      } catch {
        return false;
      }
    }
    return false;
  };
}
