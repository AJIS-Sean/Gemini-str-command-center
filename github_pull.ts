import { execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";

function run() {
  const token = process.env.GITHUB_TOKEN ? process.env.GITHUB_TOKEN.trim() : "";
  
  let repoUrl = "https://github.com/sbradley-karta/Gemini-str-command-center.git";
  if (token) {
    repoUrl = `https://${token}@github.com/sbradley-karta/Gemini-str-command-center.git`;
    console.log("GitHub Token detected in environment. Attempting authorized clone...");
  } else {
    console.log("No GITHUB_TOKEN detected in environment. Attempting public clone...");
  }

  const tempDir = path.join(process.cwd(), "temp_clone");
  
  console.log("Cleaning up old temp dir if exists...");
  if (fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  console.log("Cloning repository...");
  try {
    // Hide the URL from console stdout to prevent token leak in output logs
    execSync(`git clone --depth 1 "${repoUrl}" "${tempDir}"`, { stdio: ["ignore", "inherit", "inherit"] });
  } catch (error) {
    if (!token) {
      console.error("\n==================================================================");
      console.error("ERROR: Git clone failed. This is likely a private repository.");
      console.error("To update with the latest code, please follow these steps:");
      console.error("1. Generate a GitHub Personal Access Token (classic) with 'repo' scope.");
      console.error("2. Go to AI Studio Settings -> Secrets.");
      console.error("3. Add a new secret named 'GITHUB_TOKEN' with your token as the value.");
      console.error("4. Ask me to pull the latest code again.");
      console.error("==================================================================\n");
    } else {
      console.error("\n==================================================================");
      console.error("ERROR: Git clone failed even with the provided GITHUB_TOKEN.");
      console.error("Please verify that your GITHUB_TOKEN is valid and has 'repo' scopes.");
      console.error("==================================================================\n");
    }
    process.exit(1);
  }

  console.log("Clone successful. Copying files to workspace...");
  copyRecursive(tempDir, process.cwd());
  cleanup(tempDir);
  console.log("Update completed successfully!");
}

function cleanup(dir: string) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function copyRecursive(src: string, dest: string) {
  const exists = fs.existsSync(src);
  const stats = exists && fs.statSync(src);
  const isDirectory = exists && stats && stats.isDirectory();
  if (isDirectory) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    fs.readdirSync(src).forEach((childItemName) => {
      // Skip git and node_modules
      if (childItemName === ".git" || childItemName === "node_modules") {
        return;
      }
      copyRecursive(path.join(src, childItemName), path.join(dest, childItemName));
    });
  } else {
    const baseName = path.basename(dest);
    // Skip config files that are specific to the workspace deployment environment
    if (baseName === "metadata.json") {
      console.log("Skipping metadata.json to preserve workspace configuration");
      return;
    }
    if (baseName === "firebase-applet-config.json") {
      console.log("Skipping firebase-applet-config.json to preserve workspace firebase config");
      return;
    }
    if (baseName === ".env") {
      console.log("Skipping .env to preserve local secrets");
      return;
    }
    if (baseName === "github_pull.ts") {
      return;
    }
    // Delete target file first if it's a symlink or to ensure writeability
    if (fs.existsSync(dest)) {
      try {
        fs.unlinkSync(dest);
      } catch (e) {}
    }
    fs.copyFileSync(src, dest);
  }
}

run();
