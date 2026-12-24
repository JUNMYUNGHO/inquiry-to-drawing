import { handleStatus } from '../agent/http.js';

export function GET() {
  return handleStatus();
}
