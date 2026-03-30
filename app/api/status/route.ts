import { NextRequest } from 'next/server';
import { queue } from '@/lib/queue';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      // Envoyer l'état initial
      const sendState = () => {
        const jobs = queue.getAll();
        const data = `data: ${JSON.stringify(jobs)}\n\n`;
        controller.enqueue(encoder.encode(data));
      };

      sendState();

      // Écouter les mises à jour
      const handler = () => sendState();
      queue.on('update', handler);

      // Heartbeat toutes les 10s pour garder la connexion ouverte
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': heartbeat\n\n'));
        } catch {
          clearInterval(heartbeat);
        }
      }, 10000);

      // Cleanup à la fermeture
      request.signal.addEventListener('abort', () => {
        queue.off('update', handler);
        clearInterval(heartbeat);
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
