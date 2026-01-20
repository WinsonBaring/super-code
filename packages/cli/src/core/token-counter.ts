import { encodingForModel, Tiktoken, TiktokenModel } from "js-tiktoken";
import { Message } from "./types.js";

export class TokenCounter {
    private encoder: Tiktoken;

    constructor(model: string = "gpt-4o") {
        try {
            this.encoder = encodingForModel(model as TiktokenModel);
        } catch {
            // Fallback for unknown models (like gemini aliases) to cl100k_base (gpt-4)
            this.encoder = encodingForModel("gpt-4");
        }
    }

    public count(text: string): number {
        return this.encoder.encode(text).length;
    }

    public countMessage(message: Message): number {
        let count = 0;
        // Role + Content
        count += this.count(message.role);
        count += this.count(typeof message.content === 'string' ? message.content : JSON.stringify(message.content));

        // Attachments
        if (message.attachments) {
            for (const att of message.attachments) {
                count += this.count(att.content); // Simplified
            }
        }

        // Tool Calls (Approx)
        if (message.toolCalls) {
            for (const tc of message.toolCalls) {
                count += this.count(tc.name);
                count += this.count(JSON.stringify(tc.arguments));
            }
        }

        return count + 4; // Message overhead approximation
    }

    public countMessages(messages: Message[]): number {
        return messages.reduce((acc, msg) => acc + this.countMessage(msg), 0);
    }
}
