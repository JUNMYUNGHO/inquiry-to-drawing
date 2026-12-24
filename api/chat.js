import { handleChat } from '../agent/http.js';

export function POST(request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  return handleChat(request, { ip });
}
