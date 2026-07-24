const { WebSocketServer } = require('ws');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

// Render / cloud hosting providers pass the port via environment variable PORT
const PORT = process.env.PORT || 8080;
const wss = new WebSocketServer({ port: PORT });

console.log(`[MTE Execution Engine] WebSocket server running on port ${PORT}`);

wss.on('connection', (ws) => {
    let processInstance = null;
    let tempFilePath = null;

    console.log('Client connected to execution engine.');

    ws.on('message', (message) => {
        try {
            const parsed = JSON.parse(message);

            // Handle execution request
            if (parsed.type === 'run') {
                const { language, code } = parsed;

                // Ensure previous process clean-up before spawning a new one
                cleanup();

                // Support Python execution
                if (language === 'python') {
                    tempFilePath = path.join(__dirname, `temp_${Date.now()}_${Math.random().toString(36).substring(7)}.py`);
                    fs.writeFileSync(tempFilePath, code);

                    // Spawn Python in unbuffered mode (-u) for real-time streaming
                    processInstance = spawn('python', ['-u', tempFilePath]);

                    // Stream stdout to WebSocket client
                    processInstance.stdout.on('data', (data) => {
                        if (ws.readyState === ws.OPEN) {
                            ws.send(JSON.stringify({ type: 'output', data: data.toString() }));
                        }
                    });

                    // Stream stderr to WebSocket client
                    processInstance.stderr.on('data', (data) => {
                        if (ws.readyState === ws.OPEN) {
                            ws.send(JSON.stringify({ type: 'output', data: data.toString() }));
                        }
                    });

                    // Cleanup when execution completes
                    processInstance.on('close', (exitCode) => {
                        if (ws.readyState === ws.OPEN) {
                            ws.send(JSON.stringify({ 
                                type: 'output', 
                                data: `\r\n\x1b[32m[Process completed with code ${exitCode}]\x1b[0m\r\n` 
                            }));
                        }
                        cleanup();
                    });

                    processInstance.on('error', (err) => {
                        if (ws.readyState === ws.OPEN) {
                            ws.send(JSON.stringify({ 
                                type: 'output', 
                                data: `\r\n\x1b[31m[Execution Error: ${err.message}]\x1b[0m\r\n` 
                            }));
                        }
                        cleanup();
                    });
                } else {
                    ws.send(JSON.stringify({ 
                        type: 'output', 
                        data: `\r\n\x1b[31m[Error] Language '${language}' is not supported yet on this backend.\x1b[0m\r\n` 
                    }));
                }
            } 
            // Handle stdin/keyboard input sent from xterm.js
            else if (parsed.type === 'input' && processInstance) {
                processInstance.stdin.write(parsed.data);
            }
        } catch (err) {
            console.error('Error handling WebSocket message:', err);
        }
    });

    // Handle WebSocket termination
    ws.on('close', () => {
        console.log('Client disconnected.');
        cleanup();
    });

    // Helper function to clean up processes and temporary code files
    function cleanup() {
        if (processInstance) {
            try {
                processInstance.kill();
            } catch (e) {}
            processInstance = null;
        }
        if (tempFilePath && fs.existsSync(tempFilePath)) {
            try {
                fs.unlinkSync(tempFilePath);
            } catch (e) {}
            tempFilePath = null;
        }
    }
});