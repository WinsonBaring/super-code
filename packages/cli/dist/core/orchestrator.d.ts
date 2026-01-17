export declare class Orchestrator {
    private defaultAgent;
    private llmProvider;
    private mcpManager;
    private agents;
    constructor(configPath?: string);
    handleInput(input: string): Promise<string>;
}
