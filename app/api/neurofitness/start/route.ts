export function POST() {
  return Response.json({ error: "La edición del reto ha finalizado." }, { status: 410 });
}
