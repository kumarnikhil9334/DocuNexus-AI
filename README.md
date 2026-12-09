
# DocuNexus AI

DocuNexus AI is a multi-PDF chatbot built using React, FastAPI, MongoDB, Pinecone and Groq. It allows users to upload multiple PDF documents, ask questions and retrieve relevant information from their personal knowledge repository.

The project uses Retrieval-Augmented Generation (RAG) along with semantic caching and conversational memory to improve response relevance and reduce repeated LLM requests.

**Features**

- Multiple PDF upload and management
- Document-based question answering
- Vector embeddings and semantic search
- Multi-document retrieval
- Semantic caching
- Short-term and long-term memory
- Context-aware conversations
- Conversation history
- Real-time communication using Socket.IO
- JWT authentication
- Document source references
- User-specific knowledge repository
- Light and dark mode

**Technology Stack**

| Component | Technology |
|---|---|
| Frontend | React.js, Vite, JavaScript |
| Backend | Python, FastAPI |
| Database | MongoDB Atlas |
| Vector Database | Pinecone |
| LLM Provider | Groq |
| LLM Model | openai/gpt-oss-20b |
| Embedding Model | llama-text-embed-v2 |
| Real-Time Communication | Socket.IO |
| Authentication | JWT |
| PDF Processing | PyPDF |

**System Architecture**

```mermaid
flowchart TD
    A[React Frontend] --> B[FastAPI Backend]
    B --> C[Chat Agent]
    C --> D[Context and Memory]
    D <--> E[(MongoDB)]
    C --> F[Semantic Cache]
    F -->|Cache Hit| J[Response]
    F -->|Cache Miss| G[Pinecone]
    G --> H[Retrieved Document Context]
    H --> I[Groq LLM]
    I --> J
    J --> K[Socket.IO]
    K --> A
```

**How It Works**

1. The user uploads PDF documents.
2. Text is extracted and divided into smaller chunks.
3. Embeddings are generated and stored in Pinecone.
4. When the user asks a question, the system checks the semantic cache.
5. If a matching cached answer is unavailable, relevant document chunks are retrieved.
6. The retrieved context is passed to the language model.
7. The generated response is returned with source references.
8. Conversation history and relevant memory are maintained in MongoDB.

**Project Structure**

```text
DocuNexus-AI/
├── backend/
│   ├── app/
│   │   ├── agents/
│   │   ├── database/
│   │   ├── realtime/
│   │   ├── routes/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── config.py
│   │   └── main.py
│   └── requirements.txt
├── frontend/
│   └── frontend/
│       ├── public/
│       ├── src/
│       └── package.json
├── .gitignore
└── README.md
```

**Local Setup**

Clone the repository:

```bash
git clone -b dev https://github.com/kumarnikhil9334/DocuNexus-AI.git
cd DocuNexus-AI
```

**Backend**

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Create a `.env` file inside the backend folder and configure the required MongoDB, Pinecone, Groq and JWT settings according to `app/config.py`.

Start the backend:

```bash
python -m uvicorn app.main:application --host 127.0.0.1 --port 8002 --reload
```

Backend: http://127.0.0.1:8002

API Documentation: http://127.0.0.1:8002/docs

**Frontend**

Open a separate terminal from the project root.

```bash
cd frontend/frontend
npm install
```

Create a `.env` file:

```env
VITE_API_URL=http://127.0.0.1:8002
```

Start the frontend:

```bash
npm run dev
```

Frontend: http://localhost:5173

**Security**

The application uses JWT authentication, password hashing, document ownership validation and user-specific vector namespaces.

API keys and database credentials are managed through environment variables and should not be committed to the repository.

**Future Improvements**

- OCR support for scanned documents
- Hybrid search and reranking
- Page-level citations
- Response performance monitoring
- Conversation export
- End-to-end streaming verification
- Production deployment

**Developer**

Nikhil Kumar

M.Tech in Artificial Intelligence & Machine Learning

GitHub: https://github.com/kumarnikhil9334
