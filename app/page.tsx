'use client'

import { useState, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Textarea } from '@/components/ui/textarea'
import { callAIAgent } from '@/lib/aiAgent'
import { uploadFiles, crawlWebsite } from '@/lib/ragKnowledgeBase'
import { MessageCircle, Send, Minimize2, X, Loader2, Upload, Globe, CheckCircle, AlertCircle } from 'lucide-react'

const AGENT_ID = '698e0db0882300a13d093089'
const RAG_ID = '698e0da29cd132f4b7b4d5e6'

const THEME_VARS = {
  '--background': '160 35% 96%',
  '--foreground': '160 10% 10%',
  '--card': '160 30% 99%',
  '--card-foreground': '160 10% 15%',
  '--primary': '160 85% 35%',
  '--primary-foreground': '0 0% 100%',
  '--secondary': '160 25% 90%',
  '--secondary-foreground': '160 10% 20%',
  '--accent': '45 95% 50%',
  '--accent-foreground': '160 10% 10%',
  '--muted': '160 20% 95%',
  '--muted-foreground': '160 10% 45%',
  '--border': '160 28% 88%',
  '--input': '160 28% 88%',
  '--ring': '160 85% 35%',
  '--radius': '0.875rem'
} as React.CSSProperties

interface Message {
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
  confidence?: string
  sources_found?: boolean
}

interface AgentResponse {
  response?: string
  confidence?: string
  sources_found?: boolean
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === 'user'

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-4`}>
      <div className={`max-w-[80%] ${isUser ? 'order-2' : 'order-1'}`}>
        <div
          className={`rounded-2xl px-4 py-3 ${
            isUser
              ? 'bg-primary text-primary-foreground'
              : 'bg-card border border-border'
          }`}
        >
          {isUser ? (
            <p className="text-sm">{message.content}</p>
          ) : (
            renderMarkdown(message.content)
          )}
        </div>
        {!isUser && (message.confidence || message.sources_found !== undefined) && (
          <div className="flex gap-2 mt-2 ml-1">
            {message.confidence && (
              <Badge variant="secondary" className="text-xs">
                {message.confidence}
              </Badge>
            )}
            {message.sources_found !== undefined && (
              <Badge
                variant={message.sources_found ? 'default' : 'outline'}
                className="text-xs"
              >
                {message.sources_found ? (
                  <CheckCircle className="w-3 h-3 mr-1" />
                ) : (
                  <AlertCircle className="w-3 h-3 mr-1" />
                )}
                {message.sources_found ? 'Sources found' : 'General response'}
              </Badge>
            )}
          </div>
        )}
        <p className="text-xs text-muted-foreground mt-1 ml-1">
          {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>
    </div>
  )
}

function TypingIndicator() {
  return (
    <div className="flex justify-start mb-4">
      <div className="bg-card border border-border rounded-2xl px-4 py-3">
        <div className="flex gap-1">
          <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
          <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
          <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
      </div>
    </div>
  )
}

export default function Home() {
  const [isExpanded, setIsExpanded] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [inputValue, setInputValue] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const [hasUploadedContent, setHasUploadedContent] = useState(false)
  const [uploadMethod, setUploadMethod] = useState<'url' | 'file' | null>(null)
  const [websiteUrl, setWebsiteUrl] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const [uploadStatus, setUploadStatus] = useState<string>('')
  const [uploadError, setUploadError] = useState<string>('')
  const scrollAreaRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (scrollAreaRef.current) {
      const scrollContainer = scrollAreaRef.current.querySelector('[data-radix-scroll-area-viewport]')
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight
      }
    }
  }, [messages, isTyping])

  const handleCrawlWebsite = async () => {
    if (!websiteUrl.trim()) {
      setUploadError('Please enter a valid URL')
      return
    }

    setIsUploading(true)
    setUploadError('')
    setUploadStatus('Crawling website...')

    try {
      await crawlWebsite(websiteUrl, RAG_ID)
      setUploadStatus('Website content uploaded successfully!')
      setHasUploadedContent(true)
      setTimeout(() => {
        setUploadMethod(null)
        setMessages([
          {
            role: 'assistant',
            content: "Hi! I'm here to help you learn about our products and services. What can I help you with?",
            timestamp: new Date()
          }
        ])
      }, 1500)
    } catch (error) {
      setUploadError('Failed to crawl website. Please check the URL and try again.')
      console.error('Crawl error:', error)
    } finally {
      setIsUploading(false)
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    setIsUploading(true)
    setUploadError('')
    setUploadStatus('Uploading files...')

    try {
      const fileArray = Array.from(files)
      await uploadFiles(fileArray, RAG_ID)
      setUploadStatus('Files uploaded successfully!')
      setHasUploadedContent(true)
      setTimeout(() => {
        setUploadMethod(null)
        setMessages([
          {
            role: 'assistant',
            content: "Hi! I'm here to help you learn about our products and services. What can I help you with?",
            timestamp: new Date()
          }
        ])
      }, 1500)
    } catch (error) {
      setUploadError('Failed to upload files. Please try again.')
      console.error('Upload error:', error)
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  const handleSendMessage = async () => {
    if (!inputValue.trim() || isTyping) return

    const userMessage: Message = {
      role: 'user',
      content: inputValue.trim(),
      timestamp: new Date()
    }

    setMessages((prev) => [...prev, userMessage])
    setInputValue('')
    setIsTyping(true)

    try {
      const result = await callAIAgent(userMessage.content, AGENT_ID)

      if (result.success) {
        const agentData = result?.response?.result as AgentResponse
        const responseText = agentData?.response ?? 'I apologize, but I could not generate a response.'

        const assistantMessage: Message = {
          role: 'assistant',
          content: responseText,
          timestamp: new Date(),
          confidence: agentData?.confidence,
          sources_found: agentData?.sources_found
        }

        setMessages((prev) => [...prev, assistantMessage])
      } else {
        const errorMessage: Message = {
          role: 'assistant',
          content: 'I apologize, but I encountered an error processing your request. Please try again.',
          timestamp: new Date()
        }
        setMessages((prev) => [...prev, errorMessage])
      }
    } catch (error) {
      console.error('Agent error:', error)
      const errorMessage: Message = {
        role: 'assistant',
        content: 'I apologize, but I encountered an error. Please try again.',
        timestamp: new Date()
      }
      setMessages((prev) => [...prev, errorMessage])
    } finally {
      setIsTyping(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  const handleToggleWidget = () => {
    setIsExpanded(!isExpanded)
    if (!isExpanded && !hasUploadedContent) {
      setUploadMethod(null)
    }
  }

  const handleMinimize = () => {
    setIsExpanded(false)
  }

  const handleClose = () => {
    setIsExpanded(false)
    setMessages([])
    setHasUploadedContent(false)
    setUploadMethod(null)
  }

  return (
    <div style={THEME_VARS} className="min-h-screen bg-gradient-to-br from-[hsl(160,40%,94%)] via-[hsl(180,35%,93%)] to-[hsl(140,40%,94%)] relative">
      {/* Main Content Area */}
      <div className="container mx-auto px-4 py-16">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <h1 className="text-4xl md:text-5xl font-bold text-foreground tracking-tight">
            Welcome to Our Website
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto" style={{ lineHeight: '1.55', letterSpacing: '-0.01em' }}>
            Need help? Click the chat button in the bottom-right corner to start a conversation with our AI assistant.
          </p>

          <Card className="mt-12 border-border bg-card/75 backdrop-blur-xl">
            <CardHeader>
              <h2 className="text-2xl font-semibold">Featured Content</h2>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-muted-foreground">
                This is a demo website chat assistant. Upload your website content or files to train the assistant,
                then start asking questions!
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
                <Card className="border-border">
                  <CardContent className="pt-6 text-center">
                    <Globe className="w-8 h-8 mx-auto mb-3 text-primary" />
                    <h3 className="font-semibold mb-2">Website Crawling</h3>
                    <p className="text-sm text-muted-foreground">
                      Train the assistant by providing your website URL
                    </p>
                  </CardContent>
                </Card>
                <Card className="border-border">
                  <CardContent className="pt-6 text-center">
                    <Upload className="w-8 h-8 mx-auto mb-3 text-primary" />
                    <h3 className="font-semibold mb-2">File Upload</h3>
                    <p className="text-sm text-muted-foreground">
                      Upload documents, PDFs, or text files
                    </p>
                  </CardContent>
                </Card>
                <Card className="border-border">
                  <CardContent className="pt-6 text-center">
                    <MessageCircle className="w-8 h-8 mx-auto mb-3 text-primary" />
                    <h3 className="font-semibold mb-2">Smart Responses</h3>
                    <p className="text-sm text-muted-foreground">
                      Get accurate answers from your content
                    </p>
                  </CardContent>
                </Card>
              </div>
            </CardContent>
          </Card>

          {/* Agent Info Section */}
          <Card className="mt-8 border-border bg-card/75 backdrop-blur-xl">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-2 h-2 bg-primary rounded-full animate-pulse" />
                  <div>
                    <p className="text-sm font-medium">Website Chat Agent</p>
                    <p className="text-xs text-muted-foreground">Powered by AI • Ready to assist</p>
                  </div>
                </div>
                <Badge variant="outline" className="text-xs">
                  Agent ID: {AGENT_ID.slice(0, 8)}...
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Floating Chat Widget */}
      <div className="fixed bottom-6 right-6 z-50">
        {!isExpanded ? (
          <Button
            onClick={handleToggleWidget}
            className="w-16 h-16 rounded-full shadow-2xl bg-primary hover:bg-primary/90 transition-all duration-300 hover:scale-110"
          >
            <MessageCircle className="w-7 h-7" />
          </Button>
        ) : (
          <Card
            className="w-[350px] h-[500px] shadow-2xl border-border bg-card/75 backdrop-blur-xl flex flex-col overflow-hidden"
            style={{ borderRadius: '0.875rem' }}
          >
            {/* Header */}
            <CardHeader className="border-b border-border bg-primary text-primary-foreground p-4 flex-shrink-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-400 rounded-full" />
                  <h3 className="font-semibold">Website Assistant</h3>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="w-8 h-8 text-primary-foreground hover:bg-primary-foreground/20"
                    onClick={handleMinimize}
                  >
                    <Minimize2 className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="w-8 h-8 text-primary-foreground hover:bg-primary-foreground/20"
                    onClick={handleClose}
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>

            {/* Content Area */}
            {!hasUploadedContent ? (
              <CardContent className="flex-1 p-6 overflow-y-auto">
                {uploadMethod === null ? (
                  <div className="space-y-4">
                    <div className="text-center mb-6">
                      <MessageCircle className="w-12 h-12 mx-auto mb-3 text-primary" />
                      <h4 className="font-semibold text-lg mb-2">Welcome!</h4>
                      <p className="text-sm text-muted-foreground">
                        To get started, please upload your website content or provide a URL to crawl.
                      </p>
                    </div>

                    <Button
                      onClick={() => setUploadMethod('url')}
                      className="w-full justify-start gap-3 h-auto py-4"
                      variant="outline"
                    >
                      <Globe className="w-5 h-5" />
                      <div className="text-left">
                        <p className="font-semibold">Crawl Website</p>
                        <p className="text-xs text-muted-foreground">Enter your website URL</p>
                      </div>
                    </Button>

                    <Button
                      onClick={() => setUploadMethod('file')}
                      className="w-full justify-start gap-3 h-auto py-4"
                      variant="outline"
                    >
                      <Upload className="w-5 h-5" />
                      <div className="text-left">
                        <p className="font-semibold">Upload Files</p>
                        <p className="text-xs text-muted-foreground">Upload documents or PDFs</p>
                      </div>
                    </Button>
                  </div>
                ) : uploadMethod === 'url' ? (
                  <div className="space-y-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setUploadMethod(null)
                        setUploadError('')
                        setUploadStatus('')
                      }}
                      className="mb-2"
                    >
                      ← Back
                    </Button>
                    <div>
                      <h4 className="font-semibold mb-2">Website URL</h4>
                      <p className="text-sm text-muted-foreground mb-4">
                        Enter your website URL to crawl and index the content.
                      </p>
                      <Input
                        type="url"
                        placeholder="https://example.com"
                        value={websiteUrl}
                        onChange={(e) => setWebsiteUrl(e.target.value)}
                        disabled={isUploading}
                        className="mb-4"
                      />
                      <Button
                        onClick={handleCrawlWebsite}
                        disabled={isUploading || !websiteUrl.trim()}
                        className="w-full"
                      >
                        {isUploading ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Crawling...
                          </>
                        ) : (
                          'Start Crawling'
                        )}
                      </Button>
                    </div>
                    {uploadStatus && (
                      <div className="flex items-center gap-2 text-sm text-green-600">
                        <CheckCircle className="w-4 h-4" />
                        {uploadStatus}
                      </div>
                    )}
                    {uploadError && (
                      <div className="flex items-center gap-2 text-sm text-red-600">
                        <AlertCircle className="w-4 h-4" />
                        {uploadError}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setUploadMethod(null)
                        setUploadError('')
                        setUploadStatus('')
                      }}
                      className="mb-2"
                    >
                      ← Back
                    </Button>
                    <div>
                      <h4 className="font-semibold mb-2">Upload Files</h4>
                      <p className="text-sm text-muted-foreground mb-4">
                        Upload documents, PDFs, or text files to train the assistant.
                      </p>
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        onChange={handleFileUpload}
                        disabled={isUploading}
                        className="hidden"
                        id="file-upload"
                        accept=".pdf,.txt,.doc,.docx"
                      />
                      <Button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploading}
                        className="w-full"
                      >
                        {isUploading ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Uploading...
                          </>
                        ) : (
                          <>
                            <Upload className="w-4 h-4 mr-2" />
                            Select Files
                          </>
                        )}
                      </Button>
                    </div>
                    {uploadStatus && (
                      <div className="flex items-center gap-2 text-sm text-green-600">
                        <CheckCircle className="w-4 h-4" />
                        {uploadStatus}
                      </div>
                    )}
                    {uploadError && (
                      <div className="flex items-center gap-2 text-sm text-red-600">
                        <AlertCircle className="w-4 h-4" />
                        {uploadError}
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            ) : (
              <>
                {/* Messages Area */}
                <ScrollArea className="flex-1 p-4" ref={scrollAreaRef}>
                  {Array.isArray(messages) &&
                    messages.map((message, index) => (
                      <MessageBubble key={index} message={message} />
                    ))}
                  {isTyping && <TypingIndicator />}
                </ScrollArea>

                {/* Input Area */}
                <div className="border-t border-border bg-card p-4 flex-shrink-0">
                  <div className="flex gap-2">
                    <Textarea
                      value={inputValue}
                      onChange={(e) => {
                        if (e.target.value.length <= 500) {
                          setInputValue(e.target.value)
                        }
                      }}
                      onKeyDown={handleKeyDown}
                      placeholder="Type your message..."
                      className="min-h-[44px] max-h-[120px] resize-none"
                      rows={1}
                    />
                    <Button
                      onClick={handleSendMessage}
                      disabled={!inputValue.trim() || isTyping}
                      size="icon"
                      className="flex-shrink-0 w-11 h-11"
                    >
                      <Send className="w-4 h-4" />
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2 text-right">
                    {inputValue.length}/500 characters
                  </p>
                </div>
              </>
            )}
          </Card>
        )}
      </div>
    </div>
  )
}
