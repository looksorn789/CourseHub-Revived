import api from "./api";

const result = async (request) => {
  try {
    return { data: (await request).data, error: null };
  } catch (error) {
    return { data: null, error: error.response?.data?.message || error.message, code: error.code };
  }
};

/** CourseAi. The server picks the model and rules and keeps the chats; we only send the message and which chat it's for. */
export const getAiChat = () => result(api.get("/api/ai/chat"));
export const openAiChat = (id) => result(api.get(`/api/ai/chat/${id}`));
export const deleteAiChat = (id) => result(api.delete(`/api/ai/chat/${id}`));
export const deleteAllAiChats = () => result(api.delete("/api/ai/chat"));
// It may look a few things up before answering, so allow more time than usual.
export const askAi = (message, chatId) => result(api.post("/api/ai/chat", { message, chat_id: chatId }, { timeout: 120000 }));
// Asks us for more AI credits. The server writes the email.
export const sendAiInquiry = () => result(api.post("/api/ai/inquiry"));
