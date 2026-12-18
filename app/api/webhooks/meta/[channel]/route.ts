import { webhook } from "../../../../../lib/inbox/meta";
export async function GET(request:Request) { return webhook(request); }
export async function POST(request:Request) { return webhook(request); }
