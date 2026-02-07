import { useState, useEffect } from "react";
import Editor from "@monaco-editor/react";
import { Loader2, Play, RefreshCw, Terminal, ChevronDown, CheckCircle2, XCircle } from "lucide-react";

const LANGUAGES = [
  { id: "python", name: "Python", version: "3.10", editorId: "python" },
  { id: "javascript", name: "JavaScript", version: "ES6+", editorId: "javascript" },
  { id: "typescript", name: "TypeScript", version: "5.0", editorId: "typescript" },
  { id: "java", name: "Java", version: "17", editorId: "java" },
  { id: "cpp", name: "C++", version: "17", editorId: "cpp" },
  { id: "csharp", name: "C#", version: "10.0", editorId: "csharp" },
  { id: "go", name: "Go", version: "1.21", editorId: "go" },
  { id: "rust", name: "Rust", version: "1.70", editorId: "rust" },
];

const TEMPLATES: Record<string, string> = {
  python: `# Python Template
def greet(name):
    return f"Hello, {name}!"

def main():
    print(greet("World"))
    
    # Example: List comprehension
    squares = [x**2 for x in range(10)]
    print(f"Squares: {squares}")

if __name__ == "__main__":
    main()
`,
  javascript: `// JavaScript Template
function greet(name) {
  return \`Hello, \${name}!\`;
}

function main() {
  console.log(greet("World"));
  
  // Example: Array methods
  const numbers = [1, 2, 3, 4, 5];
  const doubled = numbers.map(n => n * 2);
  console.log("Doubled:", doubled);
}

main();
`,
  typescript: `// TypeScript Template
interface Person {
  name: string;
  age: number;
}

function greet(person: Person): string {
  return \`Hello, \${person.name}! You are \${person.age} years old.\`;
}

function main(): void {
  const user: Person = { name: "Alice", age: 25 };
  console.log(greet(user));
  
  // Example: Generic function
  function identity<T>(arg: T): T {
    return arg;
  }
  console.log(identity<number>(42));
}

main();
`,
  java: `// Java Template
public class Main {
    public static String greet(String name) {
        return "Hello, " + name + "!";
    }
    
    public static void main(String[] args) {
        System.out.println(greet("World"));
        
        // Example: Array iteration
        int[] numbers = {1, 2, 3, 4, 5};
        int sum = 0;
        for (int num : numbers) {
            sum += num;
        }
        System.out.println("Sum: " + sum);
    }
}
`,
  cpp: `// C++ Template
#include <iostream>
#include <string>
#include <vector>

std::string greet(const std::string& name) {
    return "Hello, " + name + "!";
}

int main() {
    std::cout << greet("World") << std::endl;
    
    // Example: Vector operations
    std::vector<int> numbers = {1, 2, 3, 4, 5};
    int sum = 0;
    for (int num : numbers) {
        sum += num;
    }
    std::cout << "Sum: " << sum << std::endl;
    
    return 0;
}
`,
  csharp: `// C# Template
using System;
using System.Linq;

class Program
{
    static string Greet(string name)
    {
        return $"Hello, {name}!";
    }
    
    static void Main()
    {
        Console.WriteLine(Greet("World"));
        
        // Example: LINQ
        var numbers = new[] { 1, 2, 3, 4, 5 };
        var sum = numbers.Sum();
        Console.WriteLine($"Sum: {sum}");
    }
}
`,
  go: `// Go Template
package main

import "fmt"

func greet(name string) string {
    return fmt.Sprintf("Hello, %s!", name)
}

func main() {
    fmt.Println(greet("World"))
    
    // Example: Slice operations
    numbers := []int{1, 2, 3, 4, 5}
    sum := 0
    for _, num := range numbers {
        sum += num
    }
    fmt.Printf("Sum: %d\\n", sum)
}
`,
  rust: `// Rust Template
fn greet(name: &str) -> String {
    format!("Hello, {}!", name)
}

fn main() {
    println!("{}", greet("World"));
    
    // Example: Iterator methods
    let numbers = vec![1, 2, 3, 4, 5];
    let sum: i32 = numbers.iter().sum();
    println!("Sum: {}", sum);
    
    let doubled: Vec<i32> = numbers.iter().map(|x| x * 2).collect();
    println!("Doubled: {:?}", doubled);
}
`,
};

interface TestCase {
  input: string;
  expected_output: string;
}

interface Question {
  id: string;
  title: string;
  description: string;
  function_name: string;
  visible_testcases: TestCase[];
  code_template?: string;
  difficulty?: string;
}

interface TestResult {
  test_number: number;
  input: string;
  expected_output: string;
  actual_output: string;
  stderr: string | null;
  passed: boolean;
  hidden: boolean;
}

export default function CodingTab() {
  const [selectedLanguage, setSelectedLanguage] = useState(LANGUAGES[0]);
  const [code, setCode] = useState(TEMPLATES.python);
  const [output, setOutput] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [showLanguageMenu, setShowLanguageMenu] = useState(false);
  const [question, setQuestion] = useState<Question | null>(null);
  const [isLoadingQuestion, setIsLoadingQuestion] = useState(true);
  const [testResults, setTestResults] = useState<TestResult[] | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  // Fetch question on mount
  const fetchQuestion = async () => {
    try {
      setIsLoadingQuestion(true);
      setTestResults(null);
      const response = await fetch("http://localhost:8000/coding/question/random");
      const data = await response.json();
      setQuestion(data);
      
      // Set code template if available
      if (data.code_template && selectedLanguage.id === "python") {
        setCode(data.code_template);
      }
    } catch (error) {
      console.error("Error fetching question:", error);
    } finally {
      setIsLoadingQuestion(false);
    }
  };

  // Fetch question on component mount
  useEffect(() => {
    fetchQuestion();
  }, []);

  const handleLanguageChange = (language: typeof LANGUAGES[0]) => {
    setSelectedLanguage(language);
    setCode(TEMPLATES[language.id]);
    setOutput("");
    setShowLanguageMenu(false);
  };

  const handleRunCode = async () => {
    setIsRunning(true);
    setOutput("Running code...\n");
    
    try {
      const response = await fetch("http://localhost:8000/coding/code/execute", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          source_code: code,
          language: selectedLanguage.id,
          stdin: "",
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();

      // Format output
      let formattedOutput = "";
      
      if (result.error) {
        formattedOutput = `❌ Execution Error:\n${result.error}\n${result.details || ""}`;
      } else {
        if (result.stdout) {
          formattedOutput += `${result.stdout}`;
        }
        if (result.stderr) {
          formattedOutput += `\n⚠️  Errors:\n${result.stderr}`;
        }
        
        const exitCode = result.code ?? 0;
        formattedOutput += `\n\n[Process finished with exit code ${exitCode}]`;
      }

      setOutput(formattedOutput);
    } catch (error) {
      console.error("Execution error:", error);
      setOutput(`❌ Error executing code:\n${error instanceof Error ? error.message : "Unknown error"}`);
    } finally {
      setIsRunning(false);
    }
  };

  const handleTestCode = async () => {
    if (!question) return;
    
    setIsTesting(true);
    setTestResults(null);
    setOutput("Running tests...\n");
    
    try {
      const response = await fetch("http://localhost:8000/coding/code/test", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          source_code: code,
          language: selectedLanguage.id,
          question_id: question.id,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      setTestResults(result.results);
      
      // Format output - LeetCode style
      const visibleResults = result.results.filter((r: TestResult) => !r.hidden);
      const hiddenResults = result.results.filter((r: TestResult) => r.hidden);
      const visiblePassed = visibleResults.filter((r: TestResult) => r.passed).length;
      const hiddenPassed = hiddenResults.filter((r: TestResult) => r.passed).length;
      
      let output = "";
      
      if (result.passed === result.total) {
        output += "🎉 Accepted!\n\n";
        output += `All ${result.total} test cases passed!\n`;
        output += `✅ ${visiblePassed}/${visibleResults.length} Example test cases\n`;
        output += `✅ ${hiddenPassed}/${hiddenResults.length} Hidden test cases\n`;
      } else {
        output += "❌ Wrong Answer\n\n";
        output += `${result.passed}/${result.total} test cases passed\n\n`;
        
        output += `Example Tests: ${visiblePassed}/${visibleResults.length} passed\n`;
        output += `Hidden Tests: ${hiddenPassed}/${hiddenResults.length} passed\n\n`;
        
        output += "Check the test cases on the left for details.\n";
      }
      
      setOutput(output);
    } catch (error) {
      console.error("Test error:", error);
      setOutput(`❌ Error running tests:\n${error instanceof Error ? error.message : "Unknown error"}`);
    } finally {
      setIsTesting(false);
    }
  };

  const handleReset = () => {
    setCode(TEMPLATES[selectedLanguage.id]);
    setOutput("");
  };

  return (
    <div className="h-[calc(100vh-140px)] flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white">
            {isLoadingQuestion ? "Loading Question..." : question?.title || "Code Playground"}
          </h2>
          <p className="text-white/60">
            {question ? "Solve the coding challenge below" : "Practice your coding skills in multiple languages"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={fetchQuestion}
            className="flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            New Question
          </button>
          <button
            onClick={handleRunCode}
            disabled={isRunning}
            className="flex items-center gap-2 px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg font-semibold transition-colors disabled:opacity-50"
          >
            {isRunning ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            Run
          </button>
          {question && (
            <button
              onClick={handleTestCode}
              disabled={isTesting}
              className="flex items-center gap-2 px-6 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg font-semibold transition-colors disabled:opacity-50"
            >
              {isTesting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              Submit
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-5 gap-6 min-h-0">
        {/* Question Panel */}
        {question && (
          <div className="lg:col-span-2 glass-card overflow-hidden flex flex-col">
            <div className="bg-gray-900 border-b border-white/10 px-4 py-3 flex items-center justify-between">
              <span className="text-base font-bold text-emerald-400">Problem Statement</span>
              {question.difficulty && (
                <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  question.difficulty === 'Easy' ? 'bg-green-500/20 text-green-400' :
                  question.difficulty === 'Medium' ? 'bg-yellow-500/20 text-yellow-400' :
                  'bg-red-500/20 text-red-400'
                }`}>
                  {question.difficulty}
                </span>
              )}
            </div>
            <div className="flex-1 p-6 overflow-auto bg-white/95">
              <div className="prose max-w-none">
                <p className="text-gray-900 text-base leading-relaxed whitespace-pre-wrap">{question.description}</p>
                
                {question.visible_testcases && question.visible_testcases.length > 0 && (
                  <div className="mt-8">
                    <h3 className="text-gray-900 text-lg font-bold mb-4">Example Test Cases</h3>
                    {question.visible_testcases.map((testCase, idx) => {
                      // Find the corresponding test result
                      const testResult = testResults?.find(r => !r.hidden && r.test_number === idx + 1);
                      const isPassed = testResult?.passed;
                      const isFailed = testResult && !testResult.passed;
                      
                      return (
                        <div 
                          key={idx} 
                          className={`rounded-lg p-4 mb-4 border-2 ${
                            isPassed 
                              ? 'bg-green-50 border-green-500/40' 
                              : isFailed 
                              ? 'bg-red-50 border-red-500/40' 
                              : 'bg-emerald-50 border-emerald-500/30'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-gray-700 font-semibold text-sm">Test Case {idx + 1}</span>
                            {isPassed && (
                              <div className="flex items-center gap-1 text-green-600">
                                <CheckCircle2 className="w-4 h-4" />
                                <span className="text-sm font-semibold">Passed</span>
                              </div>
                            )}
                            {isFailed && (
                              <div className="flex items-center gap-1 text-red-600">
                                <XCircle className="w-4 h-4" />
                                <span className="text-sm font-semibold">Failed</span>
                              </div>
                            )}
                          </div>
                          
                          <div className="mb-3">
                            <span className="text-emerald-600 text-sm font-semibold">Input:</span>
                            <pre className="text-gray-900 bg-gray-100 rounded p-2 text-sm mt-1 border border-gray-300">{testCase.input}</pre>
                          </div>
                          
                          <div className="mb-3">
                            <span className="text-emerald-600 text-sm font-semibold">Expected Output:</span>
                            <pre className="text-gray-900 bg-gray-100 rounded p-2 text-sm mt-1 border border-gray-300">{testCase.expected_output}</pre>
                          </div>
                          
                          {testResult && (
                            <div>
                              <span className={`text-sm font-semibold ${isFailed ? 'text-red-600' : 'text-emerald-600'}`}>
                                Your Output:
                              </span>
                              <pre className={`rounded p-2 text-sm mt-1 border ${
                                isFailed 
                                  ? 'text-red-900 bg-red-100 border-red-300' 
                                  : 'text-gray-900 bg-gray-100 border-gray-300'
                              }`}>
                                {testResult.actual_output || '(no output)'}
                              </pre>
                              {testResult.stderr && (
                                <div className="mt-2">
                                  <span className="text-red-600 text-sm font-semibold">Error:</span>
                                  <pre className="text-red-900 bg-red-100 rounded p-2 text-sm mt-1 border border-red-300">{testResult.stderr}</pre>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Editor */}
        <div className={`${question ? 'lg:col-span-2' : 'lg:col-span-3'} glass-card overflow-hidden flex flex-col`}>
          <div className="bg-gray-900 border-b border-white/10 px-4 py-2 flex items-center justify-between">
            <span className="text-sm text-white/60">
              main.{selectedLanguage.id === "python" ? "py" : 
                   selectedLanguage.id === "javascript" ? "js" :
                   selectedLanguage.id === "typescript" ? "ts" :
                   selectedLanguage.id === "java" ? "java" :
                   selectedLanguage.id === "cpp" ? "cpp" :
                   selectedLanguage.id === "csharp" ? "cs" :
                   selectedLanguage.id === "go" ? "go" : "rs"}
            </span>
            
            {/* Language Selector */}
            <div className="relative">
              <button
                onClick={() => setShowLanguageMenu(!showLanguageMenu)}
                className="flex items-center gap-2 px-3 py-1.5 bg-white/5 hover:bg-white/10 text-emerald-400 rounded-lg text-xs font-medium transition-colors"
              >
                {selectedLanguage.name} {selectedLanguage.version}
                <ChevronDown className="w-3 h-3" />
              </button>
              
              {showLanguageMenu && (
                <>
                  {/* Click outside overlay - now with lower z-index */}
                  <div 
                    className="fixed inset-0 z-40" 
                    onClick={() => setShowLanguageMenu(false)}
                  />
                  
                  {/* Dropdown menu - now with higher z-index */}
                  <div className="absolute right-0 top-full mt-2 w-48 bg-gray-900 border border-white/10 rounded-lg shadow-xl z-50 overflow-hidden">
                    {LANGUAGES.map((lang) => (
                      <button
                        key={lang.id}
                        onClick={() => handleLanguageChange(lang)}
                        className={`w-full px-4 py-2.5 text-left text-sm hover:bg-white/10 transition-colors ${
                          selectedLanguage.id === lang.id 
                            ? "bg-emerald-500/20 text-emerald-400" 
                            : "text-white/80"
                        }`}
                      >
                        <div className="font-medium">{lang.name}</div>
                        <div className="text-xs text-white/50">{lang.version}</div>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="flex-1 relative">
            <Editor
              height="100%"
              language={selectedLanguage.editorId}
              theme="vs-dark"
              value={code}
              onChange={(value) => setCode(value || "")}
              options={{
                minimap: { enabled: false },
                fontSize: 14,
                padding: { top: 16 },
                scrollBeyondLastLine: false,
                automaticLayout: true,
                tabSize: selectedLanguage.id === "python" ? 4 : 2,
              }}
              loading={<Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />}
            />
          </div>
        </div>

        {/* Output */}
        <div className="glass-card flex flex-col overflow-hidden">
          <div className="bg-gray-900 border-b border-white/10 px-4 py-2 flex items-center gap-2">
            <Terminal className="w-4 h-4 text-white/60" />
            <span className="text-sm text-white/60">Output</span>
          </div>
          <div className="flex-1 bg-black/50 p-4 font-mono text-sm overflow-auto">
            {output ? (
              <pre className="text-white/80 whitespace-pre-wrap">{output}</pre>
            ) : (
              <span className="text-white/30 italic">Run code to see output...</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}