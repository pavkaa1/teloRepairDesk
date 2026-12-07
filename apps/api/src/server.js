import { buildApp } from './app.js';
import { readConfig } from './config.js';
try {
    const config = readConfig();
    const app = await buildApp(config);
    await app.listen({ host: config.host, port: config.port });
    console.log(`RepairDesk API listening on port ${config.port}`);
    let stopping = false;
    for (const signal of ['SIGINT', 'SIGTERM'])
        process.on(signal, async () => { if (stopping)
            return; stopping = true; try {
            await app.close();
        }
        catch {
            process.exitCode = 1;
        } });
}
catch {
    console.error('API startup failed. Check dependencies and environment configuration.');
    process.exitCode = 1;
}
