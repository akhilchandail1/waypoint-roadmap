// Topic: [id, title, level(core|rec|opt), description, learn[], project, resources[[label,url]], added?]
window.STAGES.push(
{id:"g",phase:"connect",name:"AI agents",intro:"Models that plan, call tools and loop. Start simple.",topics:[
["agw","What are AI agents","core","A model that decides which tools to call, in a loop, until the task is done.",[],"",[["Building effective agents","https://www.anthropic.com/engineering/building-effective-agents"]]],
["aguse","Agent use cases","core","Coding, research, support, operations, browser tasks.",[],"",[["roadmap.sh","https://roadmap.sh/ai-engineer"]]],
["wf","Workflows vs agents","core","Most problems need a fixed workflow, not an autonomous agent.",["Chaining, routing, parallelisation","Orchestrator-workers, evaluator-optimizer"],"Solve one task as a workflow and as an agent and compare reliability.",[["Building effective agents","https://www.anthropic.com/engineering/building-effective-agents"]],1],
["agreact","ReAct prompting","core","Reason, act, observe, repeat.",[],"",[["ReAct","https://www.promptingguide.ai/techniques/react"]]],
["agtools","Tools and function calling","core","Agents are only as good as their tools: names, descriptions and error messages.",["Fewer, higher-level tools","Helpful errors"],"Redesign three tools of one agent and measure task success.",[["Writing tools for agents","https://www.anthropic.com/engineering/writing-tools-for-agents"]]],
["manual","Manual implementation","core","Write the loop yourself before using a framework.",["Stop conditions","Step and cost budgets"],"A from-scratch agent in under 150 lines.",[["Building effective agents","https://www.anthropic.com/engineering/building-effective-agents"]]],
["oaag","OpenAI AgentKit and Agents SDK","rec","OpenAI's tools for building and deploying agents.",[],"",[["OpenAI Agents SDK","https://openai.github.io/openai-agents-python/"]]],
["clag","Claude Agent SDK","rec","The harness behind Claude Code, as a library.",[],"",[["Claude docs","https://docs.claude.com/"]]],
["adk","Google ADK","opt","Google's Agent Development Kit.",[],"",[["ADK docs","https://google.github.io/adk-docs/"]]],
["vtx","Vertex AI Agent Builder","opt","Google Cloud's managed agent platform.",[],"",[["Agent Builder","https://cloud.google.com/products/agent-builder"]]],
["lg","LangGraph","opt","Graph-based agent framework with checkpoints and human-in-the-loop.",[],"",[["LangGraph","https://langchain-ai.github.io/langgraph/"]],1],
["multi","Multi-agents","rec","Several agents coordinating. Powerful but costly and harder to debug.",[],"Add a research sub-agent to an existing agent.",[["Building effective agents","https://www.anthropic.com/engineering/building-effective-agents"]]],
["hitl","Human in the loop","core","Pause for approval before actions that are costly or hard to undo.",["Approval gates","Resuming a paused run"],"Add an approval step to an agent that sends or deletes something.",[["Building effective agents","https://www.anthropic.com/engineering/building-effective-agents"]],1],
["sandbox","Sandboxing and permissions","core","Run agent code and tools with the least access they need.",["Isolated execution","Allow-lists"],"",[["OWASP Top 10 for LLMs","https://genai.owasp.org/llm-top-10/"]],1],
["agev","Agent evaluation","core","Score whether the task succeeded, which tools were used and what it cost.",["Task success rate","Reading full traces"],"Write 20 tasks with checkable end states and run your agent against them.",[["Building effective agents","https://www.anthropic.com/engineering/building-effective-agents"]],1]
]},
{id:"mc",phase:"connect",name:"Model Context Protocol",intro:"The standard way to plug tools and data into AI apps.",topics:[
["mcpw","What is MCP","core","An open protocol connecting AI apps to tools and data.",[],"",[["MCP docs","https://modelcontextprotocol.io/"]]],
["mhost","MCP host","core","The AI app the user works in, such as Claude Desktop or an IDE.",[],"",[["MCP architecture","https://modelcontextprotocol.io/docs/learn/architecture"]]],
["mcli","MCP client","core","The connector inside the host that talks to one server.",[],"",[["MCP architecture","https://modelcontextprotocol.io/docs/learn/architecture"]]],
["msrv","MCP server","core","Exposes tools, resources and prompts.",[],"",[["MCP architecture","https://modelcontextprotocol.io/docs/learn/architecture"]]],
["mdata","Data layer","core","The JSON-RPC messages: tools, resources, prompts, notifications.",[],"",[["MCP architecture","https://modelcontextprotocol.io/docs/learn/architecture"]]],
["mtrans","Transport layer","core","stdio for local servers, streamable HTTP for remote ones.",[],"",[["MCP architecture","https://modelcontextprotocol.io/docs/learn/architecture"]]],
["mskills","Skills","rec","Packaged instructions and scripts an agent loads when a task needs them.",[],"",[["roadmap.sh","https://roadmap.sh/ai-engineer"]]],
["mapps","Apps","opt","Interactive UI that MCP servers can return inside the chat.",[],"",[["MCP docs","https://modelcontextprotocol.io/"]]],
["mbs","Building an MCP server","core","Wrap one of your own APIs as an MCP server.",[],"Build an MCP server for one of your own APIs.",[["Build a server","https://modelcontextprotocol.io/docs/develop/build-server"]]],
["mbc","Building an MCP client","rec","Connect your own app to MCP servers.",[],"",[["Build a client","https://modelcontextprotocol.io/docs/develop/build-client"]]],
["mlocal","Connect to a local server","core","Run a server on your machine over stdio.",[],"",[["MCP docs","https://modelcontextprotocol.io/"]]],
["mremote","Connect to a remote server","core","Use hosted servers over HTTP, with auth.",[],"",[["MCP docs","https://modelcontextprotocol.io/"]]]
]},
{id:"s",phase:"ship",name:"AI safety and ethics",intro:"Untrusted text can hijack your model. Design so a hijack can't do damage.",topics:[
["inj","Prompt injection attacks","core","Direct and indirect injection through documents, web pages and tool results.",["Least-privilege tools","Output filtering"],"Attack your own agent with 10 injections and fix what works.",[["OWASP Top 10 for LLMs","https://genai.owasp.org/llm-top-10/"],["Simon Willison on injection","https://simonwillison.net/tags/prompt-injection/"]]],
["secpriv","Security and privacy concerns","core","Data leaks, PII, logging sensitive prompts, vendor data policies.",[],"",[["OWASP Top 10 for LLMs","https://genai.owasp.org/llm-top-10/"]]],
["bias","Bias and fairness","core","Models reflect biases in their data. Test across user groups.",[],"",[["roadmap.sh","https://roadmap.sh/ai-engineer"]]],
["modapi","Content moderation APIs","rec","Classify inputs and outputs for harmful content.",[],"",[["OpenAI docs","https://platform.openai.com/docs"]]],
["euid","Adding end-user IDs in prompts","rec","Tag requests with user IDs so abuse can be traced.",[],"",[["OpenAI docs","https://platform.openai.com/docs"]]],
["adv","Conducting adversarial testing","core","Red-team your app before users do.",[],"",[["OWASP Top 10 for LLMs","https://genai.owasp.org/llm-top-10/"]]],
["robpe","Robust prompt engineering","core","Prompts that hold up against odd or hostile input.",[],"",[["Prompting guide","https://www.promptingguide.ai/"]]],
["kyc","Know your customers and use cases","rec","Safety depends on who uses it and for what.",[],"",[["roadmap.sh","https://roadmap.sh/ai-engineer"]]],
["cio","Constraining outputs and inputs","core","Length limits, schemas, allow-lists, validation.",[],"",[["OWASP Top 10 for LLMs","https://genai.owasp.org/llm-top-10/"]]],
["guard","Guardrails for sensitive domains","rec","Extra checks for health, legal and finance.",[],"Add input and output guards to a sensitive-domain assistant.",[["OWASP Top 10 for LLMs","https://genai.owasp.org/llm-top-10/"]],1]
]},
{id:"ev",phase:"ship",name:"Evaluations",intro:"The skill that separates demos from products. Spend real time here.",topics:[
["err","Error analysis","core","Read real outputs, label failures, find patterns. Do this before picking metrics.",["Failure taxonomies","Prioritising by frequency"],"Review 100 outputs from one project and group failures into 5 categories.",[["Hamel Husain on evals","https://hamel.dev/blog/posts/evals/"]],1],
["gold","Test sets","core","Versioned inputs with expected behaviour. Your safety net.",["Real cases","Careful synthetic data","Edge cases"],"Create a 100-case test set for one feature and store it in git.",[["Hamel Husain on evals","https://hamel.dev/blog/posts/evals/"]],1],
["det","Deterministic evals","core","Code checks: schema valid, has citation, no PII, under length.",[],"Write 10 assertions that run on every output.",[["promptfoo","https://www.promptfoo.dev/"]]],
["judge","Model-based evals (LLM-as-judge)","core","A model grades outputs. Check that the judge agrees with you.",["Pass or fail beats 1–10 scores","Measuring agreement"],"Build a judge and measure agreement with 50 of your labels.",[["Using LLM judges","https://hamel.dev/blog/posts/llm-judge/"]]],
["human","Human evals","core","People review samples. The ground truth your other evals are checked against.",[],"",[["Hamel Husain on evals","https://hamel.dev/blog/posts/evals/"]]],
["metrics","Evaluation metrics","core","Accuracy, faithfulness, relevance, task success, latency, cost.",[],"",[["Ragas","https://docs.ragas.io/"]]],
["regr","Regression testing","core","Every prompt or model change runs the eval suite before merging.",["Evals in GitHub Actions","Blocking bad changes"],"Fail a pull request automatically when the eval score drops.",[["promptfoo","https://www.promptfoo.dev/"]]],
["deepeval","DeepEval","opt","Pytest-style LLM eval library.",[],"",[["DeepEval","https://deepeval.com/"]]],
["ragas","RAGAS","rec","Eval library focused on RAG.",[],"",[["Ragas","https://docs.ragas.io/"]]],
["online","Online evals and user feedback","rec","Measure quality in production with feedback and sampled reviews.",[],"Add feedback buttons and a weekly review of 20 traces.",[["Langfuse","https://langfuse.com/docs"]],1]
]},
{id:"o",phase:"ship",name:"Observability and production",intro:"Making it reliable, fast and affordable for real users.",topics:[
["trace","Tracing and logging","core","See every prompt, tool call, latency and cost.",[],"Add tracing to one project and find its slowest step.",[["Langfuse","https://langfuse.com/docs"]]],
["costmon","Cost and latency monitoring","core","Track cost per request and per user, and p95 latency.",[],"",[["Langfuse","https://langfuse.com/docs"]]],
["prodmon","Production monitoring","core","Alerts on errors, cost spikes and quality drops.",[],"",[["Langfuse","https://langfuse.com/docs"]]],
["o-lf","Langfuse","rec","Open-source tracing, evals and prompt management.",[],"",[["Langfuse","https://langfuse.com/docs"]]],
["o-ls","LangSmith","opt","LangChain's tracing and eval platform.",[],"",[["LangSmith","https://www.langchain.com/langsmith"]]],
["o-hc","Helicone","opt","Proxy-based logging and cost tracking.",[],"",[["Helicone","https://www.helicone.ai/"]]],
["o-ar","Arize AI","opt","ML and LLM observability platform, with open-source Phoenix.",[],"",[["Arize","https://arize.com/"]]],
["costopt","Cost optimisation","core","Model routing, caching and shorter prompts can cut cost several times.",[],"Cut one feature's cost in half without its eval score dropping.",[["Claude docs","https://docs.claude.com/"]],1],
["rel","Reliability and fallbacks","core","Rate limits, timeouts, outages, idempotent retries, queues.",[],"Make your app survive the primary provider going down.",[["OpenAI docs","https://platform.openai.com/docs"]],1],
["ux","AI product UX","rec","Streaming, citations, editable outputs and designing for wrong answers.",[],"Add citations and an edit-before-send step to one feature.",[["Vercel AI SDK","https://ai-sdk.dev/"]],1],
["cicd","CI/CD for AI apps","rec","Test, evaluate and release prompts and code through one pipeline.",["Staged rollouts","Rollback"],"",[["GitHub Actions","https://docs.github.com/en/actions"]],1]
]},
{id:"mm",phase:"extend",name:"Multimodal AI",intro:"Images, audio and video in and out.",topics:[
["mmuse","Multimodal use cases","core","Document understanding, visual Q&A, voice assistants, media generation.",[],"",[["roadmap.sh","https://roadmap.sh/ai-engineer"]]],
["imgu","Image understanding","core","Vision models read images, screenshots and scanned documents.",[],"Extract a table from a photo of a printed form.",[["OpenAI docs","https://platform.openai.com/docs"]]],
["imgg","Image generation","rec","Text to image, editing and inpainting.",[],"",[["Gemini API docs","https://ai.google.dev/"]]],
["vidu","Video understanding","opt","Models that answer questions about video.",[],"",[["Gemini API docs","https://ai.google.dev/"]]],
["audio","Audio processing","rec","Cleaning, segmenting and analysing audio.",[],"",[["roadmap.sh","https://roadmap.sh/ai-engineer"]]],
["stt","Speech-to-text","core","Transcription quality, accents, code-mixed speech, latency.",["Word error rate","Streaming transcription"],"Measure word error rate on 20 Hindi-English clips across two providers.",[["Whisper","https://github.com/openai/whisper"]]],
["tts","Text-to-speech","core","Natural voices, low latency, interruptions.",[],"Build a reply loop with under one second to first audio.",[["OpenAI docs","https://platform.openai.com/docs"]]],
["rt","Realtime voice agents","rec","Turn-taking, barge-in, telephony and tool calls mid-conversation.",["Voice activity detection","WebRTC and SIP"],"A phone agent that books an appointment end to end.",[["Pipecat","https://docs.pipecat.ai/"],["LiveKit Agents","https://docs.livekit.io/agents/"]],1],
["oavis","OpenAI Vision API","rec","Image inputs to OpenAI models.",[],"",[["OpenAI docs","https://platform.openai.com/docs"]]],
["dalle","DALL-E API","opt","OpenAI image generation.",[],"",[["OpenAI docs","https://platform.openai.com/docs"]]],
["nano","Nano Banana API","opt","Google's Gemini image generation and editing model.",[],"",[["Gemini API docs","https://ai.google.dev/"]]],
["whisp","Whisper API","rec","OpenAI speech-to-text, also open-source.",[],"",[["Whisper","https://github.com/openai/whisper"]]],
["mmhf","Hugging Face multimodal models","opt","Open models for vision, speech and more.",[],"",[["HF Tasks","https://huggingface.co/tasks"]]],
["lcmm","LangChain for multimodal apps","opt","Multimodal inputs through LangChain.",[],"",[["LangChain","https://python.langchain.com/"]]],
["limm","LlamaIndex for multimodal apps","opt","Multimodal RAG with LlamaIndex.",[],"",[["LlamaIndex","https://docs.llamaindex.ai/"]]]
]},
{id:"om",phase:"extend",name:"Open models and fine-tuning",intro:"Run and adapt models yourself when privacy, cost or control demand it.",topics:[
["quant","Quantisation","rec","Smaller, faster models with 4-bit or 8-bit weights.",[],"",[["Hugging Face LLM course","https://huggingface.co/learn/llm-course"]],1],
["serve","Serving with vLLM","opt","High-throughput serving for production.",[],"Serve a 7B model with vLLM on a rented GPU.",[["vLLM","https://docs.vllm.ai/"]],1],
["ft","Fine-tuning with LoRA","rec","Teach style, format or narrow skills cheaply.",["When to fine-tune vs prompt vs RAG","LoRA and QLoRA","Training data prep"],"Fine-tune a small model for one extraction task and beat its prompted baseline.",[["Unsloth","https://docs.unsloth.ai/"],["PEFT","https://huggingface.co/docs/peft"]],1],
["dist","Distillation","opt","Use a big model's outputs to train a small, cheap one.",[],"Distil one narrow task into a small model.",[["Hugging Face LLM course","https://huggingface.co/learn/llm-course"]],1]
]},
{id:"dt",phase:"extend",name:"AI coding tools",intro:"Use AI to build faster. Learn one tool deeply.",topics:[
["cc","Claude Code","rec","Anthropic's agentic coding tool for the terminal and IDE.",[],"",[["Claude docs","https://docs.claude.com/"]]],
["codex","Codex","opt","OpenAI's coding agent.",[],"",[["Codex","https://openai.com/codex/"]]],
["cursor","Cursor","rec","AI-first code editor.",[],"",[["Cursor","https://cursor.com/"]]],
["gcli","Gemini CLI","opt","Google's open-source terminal coding agent.",[],"",[["Gemini CLI","https://github.com/google-gemini/gemini-cli"]]],
["opencode","OpenCode","opt","Open-source terminal coding agent.",[],"",[["OpenCode","https://opencode.ai/"]]],
["replit","Replit","opt","Browser IDE with an AI agent that builds and deploys apps.",[],"",[["Replit","https://replit.com/"]]]
]},
{id:"c",phase:"prove",name:"Capstone",intro:"Prove it. Each project ships with evals, tracing and a write-up.",topics:[
["cp1","RAG product with evals","core","Hybrid search, citations, a 100-case eval suite and CI.",[],"Publish it with a short write-up of your eval results.",[["AI Engineering by Chip Huyen","https://www.oreilly.com/library/view/ai-engineering/9781098166298/"]],1],
["cp2","Agent with MCP tools","core","Real work through two or more MCP servers, with tracing and injection tests.",[],"Write a post-mortem of its three worst failures.",[["Building effective agents","https://www.anthropic.com/engineering/building-effective-agents"]],1],
["cp3","Write and share","rec","Posts or videos about what you built and measured.",[],"Publish one technical post per project.",[["Hamel Husain's blog","https://hamel.dev/"]],1]
]}
);
