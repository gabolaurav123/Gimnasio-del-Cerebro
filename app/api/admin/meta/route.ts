import { settings } from "../../../../lib/inbox/meta";
export async function GET(request:Request) { return settings(request); }
export async function POST(request:Request) { return settings(request); }
