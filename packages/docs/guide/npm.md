# NPM & Installation Guide

## Global Installation (User)

To install the Super Code CLI globally on your machine:

```bash
npm install -g @winson3213/super-code-cli
```

Once installed, you can run the CLI from anywhere:

```bash
super-code start
```

## Running via NPX

You can also run the CLI without installing it globally using `npx`:

```bash
npx @super-code/cli start
```

## Development Setup

If you are contributing to the codebase or running from source:

### Prerequisites
- Node.js (v18 or higher)
- NPM or Yarn

### 1. Clone & Install
Clone the repository and install dependencies from the root:

```bash
git clone https://github.com/super-code/monorepo.git
cd monorepo
npm install
```

### 2. Build
Build all packages in the workspace:

```bash
npm run build
```

### 3. Run CLI Locally
To run the CLI from the source:

```bash
npm start --workspace=@super-code/cli
```

### 4. Watch Mode
To run in watch mode (auto-restart on changes):

```bash
npm run dev --workspace=@super-code/cli
```
