import { handleEmailMfaRequest } from '../../server/emailMfa.js';

export const config = { maxDuration: 15 };

export default async function handler(req, res) {
  const result = await handleEmailMfaRequest({
    method: req.method,
    headers: req.headers,
    body: req.body,
    env: process.env
  });
  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(result.body));
}
