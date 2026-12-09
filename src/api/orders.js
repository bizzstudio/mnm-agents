import client from "./client";

// האפליקציה יוצרת הצעות מחיר בלבד (orderType:"quote"). השרת אוכף זאת גם כן.
// payload: { mainCustomerId, customerId?, cart:[{product, quantity, price}], orderType:"quote", note? }
export const createOrder = async (payload) => {
  const { data } = await client.post("/agent/orders", payload);
  return data;
};

// עריכה ושליחה חוזרת לאישור של הצעה שלא אושרה במשרד. אותו מספר הצעה.
// payload: { cart:[{product, quantity, price}], note?, priceApprovalNote? }
export const resubmitOrder = async (id, payload) => {
  const { data } = await client.put(`/agent/orders/${id}`, payload);
  return data;
};

export const listOrders = async (params = {}) => {
  const { data } = await client.get("/agent/orders", { params });
  return data;
};

export const getOrder = async (id) => {
  const { data } = await client.get(`/agent/orders/${id}`);
  return data;
};

// ===================== מסמך ההצעה, שליחה ללקוח, מצב אישור =====================

// גרסת ה-HTML של המסמך — לשימוש בהדפסה (ראה utils/printDocument).
export const fetchQuoteHtml = async (id) => {
  const { data } = await client.get(`/agent/orders/${id}/html`, {
    responseType: "text",
  });
  return data;
};

// הורדת קובץ שנשלף כ-blob דרך axios (ולא ע"י פתיחת URL בטאב חדש), כי
// ה-Authorization נשלח ב-header — כתובת "עירומה" בטאב חדש תחזור 401.
// בשגיאה התשובה מגיעה גם היא כ-blob, ולכן ממירים אותה חזרה ל-JSON כדי
// שההודעה מהשרת (למשל "ממתין לאישור מחירים") תוצג למשתמש.
const downloadBlob = async (path, fileName) => {
  let blob;
  try {
    ({ data: blob } = await client.get(path, { responseType: "blob" }));
  } catch (err) {
    const data = err?.response?.data;
    if (data instanceof Blob) {
      try {
        err.response.data = JSON.parse(await data.text());
      } catch {
        /* לא JSON — משאירים כמו שהוא */
      }
    }
    throw err;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};

export const downloadQuotePdf = (id, fileName) =>
  downloadBlob(`/agent/orders/${id}/pdf`, fileName || `הצעת-מחיר-${id}.pdf`);

// קובץ אקסל של ההצעה — אותם נתונים וסכומים כמו ה-PDF.
export const downloadQuoteExcel = (id, fileName) =>
  downloadBlob(`/agent/orders/${id}/xlsx`, fileName || `הצעת-מחיר-${id}.xlsx`);

// שליחת ההצעה ללקוח במייל (עם PDF מצורף וקישור לאישור).
export const sendQuoteToCustomer = async (id, { email, message } = {}) => {
  const { data } = await client.post(`/agent/orders/${id}/send`, { email, message });
  return data; // { sentToEmail, url, quote }
};

// קישור צפייה/אישור לשיתוף (וואטסאפ / העתקה), בלי שליחת מייל.
export const getQuoteShareLink = async (id) => {
  const { data } = await client.post(`/agent/orders/${id}/share-link`);
  return data; // { token, url, expiresAt, quote }
};

// עדכון ידני של תשובת הלקוח: approve | reject | reset
export const setQuoteApproval = async (id, decision, note) => {
  const { data } = await client.post(`/agent/orders/${id}/approval`, { decision, note });
  return data; // { quote }
};
