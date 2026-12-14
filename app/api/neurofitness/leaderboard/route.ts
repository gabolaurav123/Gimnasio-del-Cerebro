export function GET() {
  return Response.json({ error: "La edición del reto ha finalizado." }, { status: 410 });
}
