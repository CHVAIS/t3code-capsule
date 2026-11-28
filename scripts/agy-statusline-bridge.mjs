const url = process.argv[2];

async function readStdin() {
  process.stdin.setEncoding('utf8');
  let data = '';
  for await (const chunk of process.stdin) {
    data += chunk;
  }
  return data;
}

async function main() {
  if (!url || !url.startsWith('http://127.0.0.1:')) {
    process.stdout.write('ok');
    return;
  }
  try {
    const body = await readStdin();
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(2500),
    });
  } catch {
    // Always exit cleanly so agy CLI never trips its statusLine circuit breaker.
  }
  process.stdout.write('ok');
}

await main();
