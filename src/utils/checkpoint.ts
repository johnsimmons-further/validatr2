import inquirer from "inquirer";
import chalk from "chalk";

/**
 * Display data as a table in the terminal and prompt the user to review it
 * before continuing. Replaces R's stop() checkpoints.
 */
export async function checkpoint(
  message: string,
  data?: Array<Record<string, any>>,
  options?: { allowOverride?: boolean },
): Promise<"continue" | "override"> {
  if (data && data.length > 0) {
    // Show first 20 rows as a preview
    const preview = data.slice(0, 20);
    console.table(preview);
    if (data.length > 20) {
      console.log(chalk.gray(`  ... and ${data.length - 20} more rows`));
    }
    console.log(chalk.gray(`  Total: ${data.length} rows\n`));
  }

  const choices: Array<{ name: string; value: string }> = [
    { name: "Continue", value: "continue" },
  ];

  if (options?.allowOverride) {
    choices.push({
      name: "Load override CSV (update lookups externally first)",
      value: "override",
    });
  }

  choices.push({ name: "Abort", value: "abort" });

  const { action } = await inquirer.prompt([
    {
      type: "list",
      name: "action",
      message,
      choices,
    },
  ]);

  if (action === "abort") {
    console.log(chalk.yellow("\nAborted by user."));
    process.exit(0);
  }

  return action as "continue" | "override";
}
