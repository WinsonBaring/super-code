export class CommandRegistry {
    commands = new Map();
    register(command) {
        this.commands.set(command.name, command);
    }
    get(name) {
        return this.commands.get(name);
    }
    getAll() {
        return Array.from(this.commands.values());
    }
    getNames() {
        return Array.from(this.commands.keys());
    }
}
