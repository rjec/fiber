import { motion } from 'motion/react';
import React, { useEffect, useState, useRef } from 'react';
import { User } from 'firebase/auth';
import { getAccessToken, googleSignIn, initAuth, logout } from './lib/auth';
import { fetchFolders, getFolderContext } from './lib/drive';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell } from 'recharts';
import { Folder, FileText, Send, LogOut, File, Cloud, LayoutGrid, Zap, Terminal } from 'lucide-react';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

interface Message {
  role: 'user' | 'ai';
  content: string;
  chartData?: any;
}

export default function App() {
  const [needsAuth, setNeedsAuth] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [folders, setFolders] = useState<any[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'chat' | 'pipes'>('chat');
  
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [folderContext, setFolderContext] = useState<string>('');
  const [contextFiles, setContextFiles] = useState<any[]>([]);
  
  const [pipeCode, setPipeCode] = useState('');
  const [pipeInput, setPipeInput] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    initAuth(
      (user, token) => {
        setUser(user);
        setNeedsAuth(false);
        loadFolders(token);
      },
      () => {
        setNeedsAuth(true);
        setUser(null);
      }
    );
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const loadFolders = async (token: string) => {
    try {
      const f = await fetchFolders(token);
      setFolders(f);
    } catch (e) {
      console.error(e);
    }
  };

  const handleLogin = async () => {
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setNeedsAuth(false);
        loadFolders(result.accessToken);
      }
    } catch (err) {
      console.error('Login failed:', err);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSelectFolder = async (folder: any) => {
    setSelectedFolder(folder);
    setMessages([{ role: 'ai', content: `I've opened **${folder.name}**. I'm reading its contents...` }]);
    setLoading(true);
    try {
      const token = await getAccessToken();
      const { files, context } = await getFolderContext(folder.id, token!);
      setContextFiles(files);
      setFolderContext(context);
      setMessages([{ role: 'ai', content: `Ready! I found ${files.length} files in **${folder.name}**. You can ask me questions about them or ask me to visualize the data.` }]);
    } catch (e) {
      console.error(e);
      setMessages([{ role: 'ai', content: 'Failed to read folder contents.' }]);
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async () => {
    if (!input.trim() || !selectedFolder || loading) return;
    
    const userMsg = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    setLoading(true);
    
    try {
      // 1. Check if the user is asking for a chart
      const isChartRequest = userMsg.toLowerCase().includes('chart') || userMsg.toLowerCase().includes('graph') || userMsg.toLowerCase().includes('visualize') || userMsg.toLowerCase().includes('plot');
      
      if (isChartRequest) {
        const res = await fetch('/api/gemini/generate-chart', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: userMsg, filesContext: folderContext })
        });
        const json = await res.json();
        
        if (json.data && json.data.type) {
          setMessages(prev => [...prev, { role: 'ai', content: "Here is the visualization you requested:", chartData: json.data }]);
        } else {
          setMessages(prev => [...prev, { role: 'ai', content: "I couldn't generate a valid chart from the data based on your request." }]);
        }
      } else {
        const res = await fetch('/api/gemini/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: userMsg, filesContext: folderContext })
        });
        const json = await res.json();
        if (json.error) throw new Error(json.error);
        setMessages(prev => [...prev, { role: 'ai', content: json.text }]);
      }
    } catch (e: any) {
      console.error(e);
      setMessages(prev => [...prev, { role: 'ai', content: `Error: ${e.message}` }]);
    } finally {
      setLoading(false);
    }
  };

  const handleGeneratePipe = async () => {
    if (!pipeInput) return;
    setLoading(true);
    try {
      const res = await fetch('/api/gemini/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          prompt: `Generate a complete Cloudflare Worker in TypeScript using Hono or standard fetch event to do the following: ${pipeInput}. Include comments and exports default.`,
          systemPrompt: "You are an expert infrastructure engineer generating Cloudflare Worker edge pipes. Output only the typescript code block."
        })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      
      let code = data.text.replace(/^```typescript\n?/m, '').replace(/^```\n?/m, '').replace(/```$/m, '').trim();
      setPipeCode(code);
    } catch (e: any) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  if (needsAuth) {
    return (
      <div className="min-h-screen bg-[#F2F2F2] flex flex-col items-center justify-center font-sans">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-white border border-[#E5E5E5] p-10 rounded-xl max-w-md w-full text-center shadow-sm">
           <div className="w-12 h-12 bg-black rounded flex items-center justify-center text-white font-bold mx-auto mb-6"><LayoutGrid className="w-6 h-6" /></div>
           <h1 className="text-xl font-bold text-[#1A1A1A] tracking-tight mb-2 uppercase">Workspace Omni</h1>
           <p className="text-[#888] font-medium text-sm mb-8">Connect your Google Workspace to visualize data, chat with folders, and deploy edge pipes directly.</p>
           
           <button onClick={handleLogin} disabled={isLoggingIn} className="w-full bg-[#1A1A1A] text-white rounded-[6px] py-3 text-[13px] font-semibold hover:bg-black transition-colors flex items-center justify-center gap-3">
              <svg className="w-5 h-5 bg-white rounded-full p-0.5" version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                <path fill="none" d="M0 0h48v48H0z"></path>
              </svg>
              <span>{isLoggingIn ? 'Connecting...' : 'Sign in with Google'}</span>
           </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-[#F2F2F2] text-[#1A1A1A] font-sans overflow-hidden">
      {/* Header Section */}
      <header className="h-16 bg-white border-b border-[#E5E5E5] px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-black rounded flex items-center justify-center text-white font-bold">P</div>
          <h1 className="text-lg font-bold tracking-tight">PIPEMASTER <span className="text-[#888] font-normal">/ AI STUDIO CORE</span></h1>
        </div>
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-green-500 inline-block"></span>
            <button onClick={() => logout()} className="text-[10px] uppercase font-bold tracking-[0.1em] text-[#888] hover:text-[#1A1A1A] transition-colors focus:outline-none">
              WORKSPACE: {user?.email ? user.email.split('@')[0].toUpperCase() : 'USER'}
            </button>
          </div>
          <div className="h-8 w-8 rounded-full bg-[#F2F2F2] border border-[#E5E5E5] flex items-center justify-center font-bold text-xs">
            {user?.email?.charAt(0).toUpperCase()}
          </div>
        </div>
      </header>

      {/* Main Bento Grid */}
      <div className="flex-1 grid grid-cols-1 md:grid-cols-12 md:grid-rows-8 gap-4 p-4 min-h-0 min-w-0">
        
        {/* Left: Menu & Folders */}
        <div className="md:col-span-3 md:row-span-8 bg-white border border-[#E5E5E5] rounded-xl flex flex-col overflow-hidden">
          <div className="p-4 border-b border-[#E5E5E5]">
            <div className="text-[10px] uppercase tracking-[0.1em] color-[#888] text-[#888] font-bold mb-3">Modes</div>
            <div className="flex p-1 gap-1 border border-[#E5E5E5] bg-[#F2F2F2] rounded-lg">
              <button 
                onClick={() => setActiveTab('chat')} 
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all ${activeTab === 'chat' ? 'bg-white shadow-sm border border-[#E5E5E5] text-[#1A1A1A]' : 'text-[#888] hover:text-[#1A1A1A]'}`}
              >
                Omni View
              </button>
              <button 
                onClick={() => setActiveTab('pipes')} 
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all ${activeTab === 'pipes' ? 'bg-white shadow-sm border border-[#E5E5E5] text-[#1A1A1A]' : 'text-[#888] hover:text-[#1A1A1A]'}`}
              >
                Pipe Builder
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
            {activeTab === 'chat' && (
              <>
                <div className="text-[10px] uppercase tracking-[0.1em] text-[#888] font-bold mb-3">Folders Indexed ({folders.length})</div>
                {folders.length === 0 ? (
                  <div className="text-xs text-[#888]">No folders found in Drive.</div>
                ) : (
                  <div className="space-y-2">
                    {folders.map(f => (
                      <button 
                        key={f.id}
                        onClick={() => handleSelectFolder(f)}
                        className={`w-full text-left px-3 py-2.5 rounded-lg text-xs flex items-center gap-3 transition-colors ${selectedFolder?.id === f.id ? 'bg-[#F2F2F2] border border-[#E5E5E5] text-[#1A1A1A] font-bold' : 'hover:bg-[#F9F9F9] border border-transparent text-[#666]'}`}
                      >
                        <Folder className={`w-4 h-4 shrink-0 ${selectedFolder?.id === f.id ? 'text-blue-500' : 'text-[#888]'}`} />
                        <span className="truncate">{f.name}</span>
                        {selectedFolder?.id === f.id && <span className="ml-auto px-2 py-0.5 bg-[#E6F4EA] text-[#1E8E3E] text-[9px] rounded-full font-bold">SYNCED</span>}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {activeTab === 'pipes' && (
              <div className="space-y-4">
                 <div className="text-[10px] uppercase tracking-[0.1em] text-[#888] font-bold">Cloudflare Edge</div>
                 <div className="p-3 bg-gray-50 border border-[#E5E5E5] rounded-lg">
                   <div className="flex items-center gap-2 text-[#1A1A1A] font-bold mb-2 text-sm">
                     <Cloud className="w-4 h-4" />
                     <span>Workers Hub</span>
                   </div>
                   <p className="text-xs text-[#888]">Deploy custom processing pipes directly to Cloudflare's global edge network.</p>
                 </div>
              </div>
            )}
          </div>
        </div>

        {/* Main Content Area */}
        {activeTab === 'chat' ? (
          <div className="md:col-span-9 md:row-span-8 bg-white border border-[#E5E5E5] rounded-xl flex flex-col relative overflow-hidden">
            <div className="flex justify-between items-start p-4 border-b border-[#E5E5E5] shrink-0">
               <div>
                  <div className="text-[10px] uppercase tracking-[0.1em] text-[#888] font-bold">Omni Visual Engagement</div>
                  {selectedFolder && <div className="text-xs font-bold mt-1 text-[#1A1A1A]">{selectedFolder.name}</div>}
               </div>
               {selectedFolder ? (
                  <div className="px-2 py-1 bg-[#FEF7E0] text-[#B06000] text-[10px] rounded-full font-bold">AI GENERATED VIEW</div>
               ) : (
                  <div className="px-2 py-1 bg-gray-100 text-gray-500 text-[10px] rounded-full font-bold">PENDING SELECTION</div>
               )}
            </div>

            {/* Folder context pane */}
            {selectedFolder && (
              <div className="bg-[#F9F9F9] border-b border-[#E5E5E5] p-2.5 px-4 flex gap-3 items-center overflow-x-auto whitespace-nowrap custom-scrollbar shrink-0">
                 <span className="text-[10px] font-mono text-[#888] font-bold uppercase tracking-widest">Context:</span>
                 {contextFiles.map((f, i) => (
                   <div key={i} className="flex items-center gap-1.5 text-[11px] bg-white px-2 py-1 rounded border border-[#E5E5E5] text-[#1A1A1A] font-mono">
                     <div className="w-1.5 h-1.5 rounded-full bg-blue-500"></div>
                     <span className="max-w-[120px] truncate">{f.name}</span>
                   </div>
                 ))}
                 {contextFiles.length === 0 && <span className="text-xs text-[#888]">None</span>}
              </div>
            )}

            {/* Chat Area */}
            <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6 pb-24">
              {messages.length === 0 && !selectedFolder && (
                 <div className="flex flex-col items-center justify-center h-full text-[#888] space-y-3">
                    <LayoutGrid className="w-12 h-12 text-[#E5E5E5]" />
                    <p className="text-sm font-semibold">Select a Workspace folder to index and examine.</p>
                 </div>
              )}
              {messages.map((msg, i) => (
                <div key={i} className={`flex gap-3 max-w-4xl mx-auto ${msg.role === 'user' ? 'justify-end' : ''}`}>
                  {msg.role === 'ai' && (
                    <div className="w-8 h-8 rounded shrink-0 bg-black flex items-center justify-center text-white">
                      <Zap className="w-4 h-4" />
                    </div>
                  )}
                  <div className={`space-y-4 ${msg.role === 'user' ? 'bg-[#1A1A1A] text-white px-4 py-3 rounded-xl rounded-tr-sm max-w-[80%] text-sm' : 'w-full text-sm leading-relaxed text-[#1A1A1A]'}`}>
                     {msg.role === 'user' ? (
                        <p>{msg.content}</p>
                     ) : (
                        <div className="prose prose-sm max-w-none prose-a:text-blue-600">
                          {msg.content}
                        </div>
                     )}
                     
                     {msg.chartData && (
                        <div className="h-80 w-full bg-white border border-[#E5E5E5] rounded-xl p-4 mt-4 shadow-sm">
                           <h3 className="text-xs font-bold text-[#888] uppercase tracking-[0.1em] mb-4">{msg.chartData.title}</h3>
                           <ResponsiveContainer width="100%" height="100%">
                              {msg.chartData.type === 'bar' ? (
                                <BarChart data={msg.chartData.data}>
                                  <XAxis dataKey={msg.chartData.xAxisKey || "name"} stroke="#888" fontSize={11} tickLine={false} axisLine={false} />
                                  <YAxis stroke="#888" fontSize={11} tickLine={false} axisLine={false} />
                                  <Tooltip contentStyle={{ backgroundColor: 'white', borderColor: '#E5E5E5', borderRadius: '8px', fontSize: '12px' }} itemStyle={{ color: '#1A1A1A' }} />
                                  <Bar dataKey="value" fill="#1A1A1A" radius={[4, 4, 0, 0]} />
                                </BarChart>
                              ) : msg.chartData.type === 'line' ? (
                                <LineChart data={msg.chartData.data}>
                                  <XAxis dataKey={msg.chartData.xAxisKey || "name"} stroke="#888" fontSize={11} tickLine={false} axisLine={false} />
                                  <YAxis stroke="#888" fontSize={11} tickLine={false} axisLine={false} />
                                  <Tooltip contentStyle={{ backgroundColor: 'white', borderColor: '#E5E5E5', borderRadius: '8px', fontSize: '12px' }} />
                                  <Line type="monotone" dataKey="value" stroke="#3b82f6" strokeWidth={3} dot={{ fill: '#3b82f6', strokeWidth: 2, r: 4 }} activeDot={{ r: 6 }} />
                                </LineChart>
                              ) : (
                                <PieChart>
                                  <Pie data={msg.chartData.data} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={60} outerRadius={80} paddingAngle={5}>
                                    {msg.chartData.data.map((entry: any, index: number) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                                  </Pie>
                                  <Tooltip contentStyle={{ backgroundColor: 'white', borderColor: '#E5E5E5', borderRadius: '8px', fontSize: '12px' }} />
                                </PieChart>
                              )}
                           </ResponsiveContainer>
                        </div>
                     )}
                  </div>
                </div>
              ))}
              {loading && activeTab === 'chat' && (
                <div className="flex gap-3 max-w-4xl mx-auto items-center">
                   <div className="w-8 h-8 rounded shrink-0 bg-black flex items-center justify-center text-white">
                      <Zap className="w-4 h-4 animate-pulse" />
                   </div>
                   <div className="text-[#888] font-mono text-xs animate-pulse">Running analysis...</div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input Form */}
            <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-[#E5E5E5] bg-[#F9F9F9] shrink-0">
              <div className="max-w-4xl mx-auto relative group">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  placeholder={selectedFolder ? "Explore these files or generate visual insights..." : "Select a folder from the sidebar first."}
                  disabled={!selectedFolder || loading}
                  className="w-full bg-white border border-[#E5E5E5] rounded-[8px] py-2.5 pl-4 pr-12 text-sm text-[#1A1A1A] placeholder-[#888] focus:outline-none focus:border-black transition-all disabled:opacity-50"
                  autoFocus
                />
                <button 
                  onClick={handleSend}
                  disabled={!input.trim() || !selectedFolder || loading}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 bg-[#1A1A1A] hover:bg-black text-white rounded-[6px] transition-colors disabled:opacity-30"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="md:col-span-9 md:row-span-8 bg-[#111] text-white rounded-xl flex flex-col relative overflow-hidden font-mono shadow-sm">
             <div className="flex justify-between items-start p-4 border-b border-[#333] shrink-0 bg-black/40">
                <div className="text-[10px] font-sans uppercase tracking-[0.1em] text-gray-500 font-bold mb-1">AI Studio Pipe Builder</div>
             </div>
             
             <div className="flex-1 overflow-y-auto p-6 md:p-8 flex flex-col">
                <div className="max-w-4xl w-full mx-auto">
                   <div className="text-green-500 mb-2 text-sm">$ ai generate --target cloudflare --type edge-agent</div>
                   <div className="text-gray-400 mb-6 text-sm">&gt; Describe the workflow pipeline to deploy.</div>
                   
                   <div className="flex gap-3 mb-8">
                      <input
                        value={pipeInput}
                        onChange={(e) => setPipeInput(e.target.value)}
                        disabled={loading}
                        placeholder="e.g. Ingest JSON webhook, summarize text using Workers AI..."
                        className="flex-1 bg-white/5 border border-white/10 rounded px-4 py-2 text-sm focus:outline-none focus:border-white/30 transition-all font-mono placeholder-gray-600"
                      />
                      <button 
                        onClick={handleGeneratePipe}
                        disabled={loading || !pipeInput.trim()}
                        className="bg-[#1A1A1A] border border-[#333] hover:bg-black hover:border-gray-600 text-white px-5 py-2 rounded font-sans font-bold text-xs uppercase tracking-widest transition-colors disabled:opacity-50 flex items-center gap-2 shrink-0"
                      >
                        {loading ? 'Compiling...' : 'Push to CF'}
                      </button>
                   </div>

                   {pipeCode && (
                      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-black/50 border border-[#333] rounded-lg overflow-hidden">
                        <div className="bg-black border-b border-[#333] px-4 py-2.5 flex items-center justify-between">
                          <span className="text-[11px] text-gray-400 tracking-wider">worker.ts</span>
                        </div>
                        <div className="p-4 overflow-x-auto text-[13px] leading-relaxed text-gray-300 font-mono whitespace-pre">
                           {pipeCode}
                        </div>
                      </motion.div>
                   )}
                </div>
             </div>
          </div>
        )}
      </div>
    </div>
  );
}
