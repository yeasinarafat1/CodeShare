import type { SupportedLanguage } from "@/constant/languages";

// Every language in SUPPORTED_LANGUAGES needs a starter snippet here, so the
// record type stays exhaustive and the editor never shows an empty buffer.
export const LANGUAGE_SNIPPETS: Record<SupportedLanguage, string> = {
  javascript: `// JavaScript Example
function greet(name) {
  console.log(\`Hello, \${name}!\`);
}

greet('World');`,

  typescript: `// TypeScript Example
interface User {
  id: number;
  name: string;
}

const user: User = {
  id: 1,
  name: 'Alice'
};

console.log(user);`,

  python: `# Python Example
def main():
    name = "World"
    print(f"Hello, {name}!")

if __name__ == "__main__":
    main()`,

  java: `// Java Example
public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, World!");
    }
}`,

  cpp: `// C++ Example
#include <iostream>
#include <vector>
#include <string>

int main() {
    std::vector<std::string> msg = {"Hello", "C++", "World", "!"};
    
    for (const auto& word : msg) {
        std::cout << word << " ";
    }
    std::cout << std::endl;
    return 0;
}`,

  c: `// C Example
#include <stdio.h>

int main() {
    printf("Hello, World!\\n");
    return 0;
}`,

  csharp: `// C# Example
using System;

namespace HelloWorld {
    class Program {
        static void Main(string[] args) {
            Console.WriteLine("Hello, World!");
        }
    }
}`,

  go: `// Go Example
package main

import "fmt"

func main() {
    fmt.Println("Hello, World!")
}`,

  rust: `// Rust Example
fn main() {
    println!("Hello, world!");
}`,

  php: `<?php
// PHP Example

function greet(string $name): void {
    echo "Hello, {$name}!\\n";
}

greet('World');`,

  ruby: `# Ruby Example
def greet(name)
  puts "Hello, #{name}!"
end

greet('World')`,

  swift: `// Swift Example
func greet(name: String) {
    print("Hello, \\(name)!")
}

greet(name: "World")`,

  kotlin: `// Kotlin Example
fun main() {
    val name = "World"
    println("Hello, $name!")
}`,

  html: `<!-- HTML Example -->
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Hello World</title>
</head>
<body>
    <h1>Hello, World!</h1>
</body>
</html>`,

  css: `/* CSS Example */
body {
    background-color: #f0f0f0;
    font-family: Arial, sans-serif;
}

h1 {
    color: #333;
    text-align: center;
}`,

  sql: `-- SQL Example
SELECT id, name, email 
FROM users 
WHERE created_at > '2023-01-01'
ORDER BY name ASC;`,

  bash: `#!/usr/bin/env bash
# Bash Example
set -euo pipefail

name="World"
echo "Hello, \${name}!"`,

  json: `{
  "message": "Hello, World!",
  "status": 200,
  "data": {
    "items": [1, 2, 3]
  }
}`,

  markdown: `# Hello, World!

A short **markdown** example.

- one item
- another item

\`\`\`js
console.log('hi');
\`\`\``,

  yaml: `# YAML Example
message: Hello, World!
status: 200
data:
  items:
    - 1
    - 2
    - 3`,

  // Nothing to lint, nothing to highlight: a buffer that stays empty would make
  // a new `.txt` file look broken, so it gets one line of usage instead.
  plaintext: `Write anything here. This file has no known language, so it is
stored as plain text.`,

  lua: `-- Lua Example
local function greet(name)
  print("Hello, " .. name .. "!")
end

greet("World")`,

  dart: `// Dart Example
void main() {
  print('Hello, World!');
}`,

  scala: `// Scala Example
object Main:
  def main(args: Array[String]): Unit =
    println("Hello, World!")`,

  r: `# R Example
numbers <- c(1, 2, 3, 4, 5)
print(mean(numbers))`,

  perl: `#!/usr/bin/perl
use strict;
use warnings;

print "Hello, World!\\n";`,

  clojure: `; Clojure Example
(defn greet [name]
  (println (str "Hello, " name "!")))

(greet "World")`,

  elixir: `# Elixir Example
defmodule Hello do
  def greet(name) do
    IO.puts("Hello, #{name}!")
  end
end`,

  fsharp: `// F# Example
let numbers = [ 1; 2; 3 ]
let sum = numbers |> List.sum
printfn "Sum: %d" sum`,

  xml: `<note>
  <to>World</to>
  <message>Hello!</message>
</note>`,

  scss: `// SCSS Example
$primary: #3b82f6;

.button {
  color: $primary;
  &:hover {
    opacity: 0.8;
  }
}`,

  less: `// Less Example
@primary: #3b82f6;

.button {
  color: @primary;
  &:hover {
    opacity: 0.8;
  }
}`,

  powershell: `# PowerShell Example
$numbers = 1..5
$numbers | ForEach-Object { Write-Output "Number: $_" }`,

  dockerfile: `# Dockerfile Example
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
CMD ["node", "index.js"]`,

  graphql: `# GraphQL Example
query GetSnippet($slug: String!) {
  snippet(slug: $slug) {
    title
    language
  }
}`,
};
