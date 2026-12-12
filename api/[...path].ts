import { app } from '../server/app.ts';

export default function handler(req: unknown, res: unknown) {
  return (app as unknown as (request: unknown, response: unknown) => void)(req, res);
}
