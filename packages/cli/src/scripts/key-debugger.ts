import readline from 'readline';

console.log('Press any key to see its code.');
console.log('Press Ctrl+C to exit.');

readline.emitKeypressEvents(process.stdin);

if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
}

process.stdin.on('keypress', (str, key) => {
    console.log();
    console.log('--- Key Pressed ---');
    console.log('Raw string:', JSON.stringify(str));
    console.log('Key object:', JSON.stringify(key, null, 2));

    if (key.ctrl && key.name === 'c') {
        process.exit();
    }
});
