import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(express.json({ limit: '10mb' }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('مفتاح Gemini API غير مهيأ على الخادم.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const AnalyzeSchema = z.object({
  imageBase64: z.string().min(100),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).default('image/jpeg'),
  handSide: z.enum(['right', 'left']).default('right'),
  label: z.string().max(80).optional(),
});

const ChatSchema = z.object({
  readingContext: z.string().max(6000),
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().min(1).max(2000),
      }),
    )
    .min(1)
    .max(30),
});

const CompareSchema = z.object({
  readingA: z.object({
    label: z.string().max(80),
    handSide: z.enum(['right', 'left']),
    elementType: z.string().max(40),
    personalityHeadline: z.string().max(200),
    overallSummary: z.string().max(2500),
    loveStyle: z.string().max(1200),
    strengths: z.array(z.string()).max(8),
  }),
  readingB: z.object({
    label: z.string().max(80),
    handSide: z.enum(['right', 'left']),
    elementType: z.string().max(40),
    personalityHeadline: z.string().max(200),
    overallSummary: z.string().max(2500),
    loveStyle: z.string().max(1200),
    strengths: z.array(z.string()).max(8),
  }),
});

const PALM_ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    isPalm: {
      type: 'boolean',
      description: 'true ONLY if the image clearly shows a human palm with visible hand lines.',
    },
    rejectionReason: {
      type: 'string',
      description: 'If isPalm is false, explain politely in Arabic why the photo cannot be analyzed.',
    },
    elementType: {
      type: 'string',
      description: 'Hand element in Arabic: اليد النارية, اليد الترابية, اليد الهوائية, or اليد المائية',
    },
    elementSummary: {
      type: 'string',
      description: 'Concise Arabic explanation of palm shape, finger ratio, and element traits.',
    },
    personalityHeadline: {
      type: 'string',
      description: 'Memorable short Arabic headline describing the palm owner temperament.',
    },
    overallSummary: {
      type: 'string',
      description: 'Rich, realistic, deeply observant Arabic summary of the palm reading grounded in visible creases.',
    },
    loveStyle: {
      type: 'string',
      description: 'Nuanced Arabic reflection on emotional tendencies based on the heart line and Venus mount.',
    },
    imageQualityNote: {
      type: 'string',
      description: 'Brief Arabic note assessing photo lighting/sharpness and which features were clearest.',
    },
    lines: {
      type: 'array',
      description: 'Analyze 4 to 5 visible palm lines with approximate visual curve coordinates (0-100 percent).',
      items: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            enum: ['heart', 'head', 'life', 'fate', 'sun'],
          },
          nameAr: { type: 'string' },
          clarity: { type: 'string' },
          depth: { type: 'string' },
          summary: { type: 'string' },
          detailedReading: { type: 'string' },
          points: {
            type: 'array',
            description: '3 to 5 points along the visible line where x and y are percentages 0..100 across the photo.',
            items: {
              type: 'object',
              properties: {
                x: { type: 'number' },
                y: { type: 'number' },
              },
              required: ['x', 'y'],
            },
          },
        },
        required: ['id', 'nameAr', 'clarity', 'depth', 'summary', 'detailedReading', 'points'],
      },
    },
    mounts: {
      type: 'array',
      description: '4 to 6 key palm mounts observed (المشتري، زحل، أبولو، عطارد، الزهرة، القمر).',
      items: {
        type: 'object',
        properties: {
          nameAr: { type: 'string' },
          prominence: { type: 'string' },
          meaning: { type: 'string' },
        },
        required: ['nameAr', 'prominence', 'meaning'],
      },
    },
    specialMarks: {
      type: 'array',
      items: { type: 'string' },
      description: 'Subtle visible intersections, forks, islands, or secondary lines noticed.',
    },
    strengths: {
      type: 'array',
      items: { type: 'string' },
      description: '4 to 5 core personal strengths suggested by the reading.',
    },
    careerPaths: {
      type: 'array',
      items: { type: 'string' },
      description: '4 to 5 career or creative domains suited to these personality traits.',
    },
    guidance: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 4 grounded, practical self-reflection steps.',
    },
  },
  required: [
    'isPalm',
    'rejectionReason',
    'elementType',
    'elementSummary',
    'personalityHeadline',
    'overallSummary',
    'loveStyle',
    'imageQualityNote',
    'lines',
    'mounts',
    'specialMarks',
    'strengths',
    'careerPaths',
    'guidance',
  ],
};

app.post('/api/palm/analyze', async (req: Request, res: Response) => {
  const parsed = AnalyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'بيانات الصورة غير صالحة. يرجى التقاط صورة أوضح والمحاولة مجدداً.' });
    return;
  }

  try {
    const { imageBase64, mimeType, handSide } = parsed.data;
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const handLabel = handSide === 'right' ? 'اليد اليمنى (الواقع والاختيار والمسار العملي)' : 'اليد اليسرى (الفطرة والطبع والقدرات الكامنة)';

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'أنت خبير متمرس في قراءة الكف (الفراسة التراثية والتحليل الرمزي للشخصية) تتحدث العربية الفصحى بأسلوب واقعي، هادئ، رصين، ومحترم. ' +
        'مهمتك تحليل صورة الكف الحقيقية بدقة بصرية عالية: افحص أولاً هل الصورة تُظهر كف إنسان واضح الخطوط أم لا. إذا لم تكن صورة كف واضح، اضبط isPalm على false واكتب سبباً لطيفاً في rejectionReason. ' +
        'عندما تكون صورة كف واضحة، صف ما تراه فعلاً في الصورة (انحناء خط القلب، طول خط الرأس واتجاهه، قوس خط الحياة وعمقه، وضوح خط المصير، شكل الكف والأصابع لتحديد العنصر، والهضاب البارزة). ' +
        'قدّم إحداثيات نسبية تقريبية (0 إلى 100) لنقاط كل خط رئيسي كما يظهر فعلياً في الصورة لرسم طبقة تفاعلية فوقها (points: 3 إلى 5 نقاط لكل خط). ' +
        'لا تدّعِ علم الغيب أو الجزم بالمستقبل، ولا تقدّم تشخيصاً طبياً؛ اجعل القراءة عميقة ومقنعة وواقعية للتأمل الشخصي وتطوير الذات. التزم التزاماً صارماً ببنية JSON المطلوبة.',
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data: cleanBase64,
        },
        {
          type: 'text',
          text: `قم بتحليل هذه الصورة الخاصة بـ ${handLabel}. اذكر تفاصيل الخطوط الأربعة الرئيسية على الأقل (heart، head، life، fate) وخط الشمس (sun) إن ظهر، مع إحداثيات تقريبية دقيقة قدر الإمكان لكل خط داخل إطار الصورة (0..100).`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: PALM_ANALYSIS_SCHEMA,
      },
      store: false,
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: 'لم يصل رد مكتمل من محرك التحليل. يرجى المحاولة مرة أخرى.' });
      return;
    }

    const result = JSON.parse(raw);
    if (!result.isPalm) {
      res.status(422).json({
        error: result.rejectionReason || 'لم نتمكن من تمييز كف واضح في الصورة. يرجى تصوير باطن الكف بإضاءة جيدة وخلفية بسيطة.',
      });
      return;
    }

    res.json({ reading: result });
  } catch (err: unknown) {
    console.error('Palm analysis error:', err);
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({ error: 'تم الوصول للحد المؤقت للطلبات، يرجى الانتظار قليلاً والمحاولة مجدداً.' });
      return;
    }
    if (msg.includes('API_KEY_INVALID') || msg.includes('403') || msg.includes('غير مهيأ')) {
      res.status(500).json({ error: 'إعداد مفتاح الذكاء الاصطناعي يحتاج مراجعة على الخادم.' });
      return;
    }
    res.status(500).json({ error: 'حدث خطأ أثناء تحليل صورة الكف. يرجى المحاولة مرة أخرى.' });
  }
});

app.post('/api/palm/chat', async (req: Request, res: Response) => {
  const parsed = ChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'صيغة الرسالة غير صالحة.' });
    return;
  }

  try {
    const { readingContext, messages } = parsed.data;
    const ai = getGeminiClient();

    const conversationInput = messages.map((m) => ({
      type: m.role === 'user' ? ('user_input' as const) : ('model_output' as const),
      content: [{ type: 'text' as const, text: m.text }],
    }));

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const stream = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'أنت مستشار قراءة الكف والوعي الذاتي داخل تطبيق "بصيرة الكف". تتحدث العربية بأسلوب دافئ، واقعي، عميق، ومختصر ومنظم دون إطالة مملة. ' +
        'لديك تقرير قراءة الكف الفعلي الخاص بالمستخدم أدناه؛ اربط إجاباتك دائماً بخطوط يده وهضابه ونقاط قوته الفعلية ولا تخترع تفاصيل تتناقض مع التقرير. ' +
        'لا تجزم بأمور الغيب أو التشخيص الطبي، وقدّم رؤية تأملية وعملية واضحة. ' +
        `\n\nملخص قراءة الكف الحالية للمستخدم:\n${readingContext}`,
      input: conversationInput,
      stream: true,
      store: false,
    });

    for await (const event of stream) {
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        res.write(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`);
      }
    }

    res.write('data: [DONE]\n\n');
    res.end();
  } catch (err: unknown) {
    console.error('Palm chat error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'تعذر إكمال المحادثة الآن. يرجى المحاولة مجدداً.' });
      return;
    }
    res.write(`data: ${JSON.stringify({ error: 'انقطع الاتصال أثناء الرد. يرجى المحاولة مجدداً.' })}\n\n`);
    res.end();
  }
});

app.post('/api/palm/compare', async (req: Request, res: Response) => {
  const parsed = CompareSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'يرجى اختيار قراءتين صالحتين للمقارنة.' });
    return;
  }

  try {
    const { readingA, readingB } = parsed.data;
    const ai = getGeminiClient();

    const compareSchema = {
      type: 'object',
      properties: {
        harmonyTitle: { type: 'string' },
        communicationStyle: { type: 'string' },
        emotionalBalance: { type: 'string' },
        sharedStrengths: { type: 'array', items: { type: 'string' } },
        growthAdvice: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' },
      },
      required: ['harmonyTitle', 'communicationStyle', 'emotionalBalance', 'sharedStrengths', 'growthAdvice', 'summary'],
    };

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'أنت محلل علاقات وطباع وفق الفراسة الرمزية لقراءة الكف. قارن بين القراءتين بأسلوب عربي واقعي ومتوازن يبرز نقاط الانسجام وطرق التواصل والنصائح العملية للتفاهم.',
      input: `قارن بين القراءة الأولى:\n${JSON.stringify(readingA)}\n\nوالقراءة الثانية:\n${JSON.stringify(readingB)}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: compareSchema,
      },
      store: false,
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: 'تعذر توليد المقارنة حالياً.' });
      return;
    }

    res.json({ comparison: JSON.parse(raw) });
  } catch (err: unknown) {
    console.error('Palm compare error:', err);
    res.status(500).json({ error: 'حدث خطأ أثناء مقارنة القراءتين.' });
  }
});

// Admin Panel Passcode Guard (in addition to Firebase Auth + Firestore rules)
const ADMIN_SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const ADMIN_TOKEN_TTL_MS = 30 * 60 * 1000;

let claimedPasscodeSalt: string | null = null;
let claimedPasscodeHash: string | null = null;

const passcodeAttempts = new Map<string, { count: number; resetAt: number }>();

function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PANEL_PASSWORD || '').trim();
}

function hashPasscode(password: string, saltHex: string): Buffer {
  return crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64);
}

function verifyPasscodeMatch(password: string): boolean {
  const envPass = getEnvAdminPasscode();
  if (envPass.length > 0) {
    const a = crypto.createHash('sha256').update(password).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    return crypto.timingSafeEqual(a, b);
  }
  if (claimedPasscodeSalt && claimedPasscodeHash) {
    const derived = hashPasscode(password, claimedPasscodeSalt);
    const stored = Buffer.from(claimedPasscodeHash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  }
  return false;
}

function signAdminSessionToken(): string {
  const exp = Date.now() + ADMIN_TOKEN_TTL_MS;
  const nonce = crypto.randomBytes(8).toString('hex');
  const payload = `${exp}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = passcodeAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    passcodeAttempts.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 8) {
    return false;
  }
  entry.count += 1;
  return true;
}

const PasscodeSchema = z.object({
  password: z.string().min(6).max(128),
});

app.get('/api/admin/passcode-status', (_req: Request, res: Response) => {
  const envConfigured = getEnvAdminPasscode().length > 0;
  const claimed = claimedPasscodeHash !== null;
  res.json({
    configured: envConfigured || claimed,
    source: envConfigured ? 'env' : claimed ? 'claimed' : 'none',
  });
});

app.post('/api/admin/setup-passcode', (req: Request, res: Response) => {
  if (getEnvAdminPasscode().length > 0 || claimedPasscodeHash !== null) {
    res.status(409).json({ error: 'تم إعداد كلمة مرور الإدارة مسبقاً.' });
    return;
  }
  const parsed = PasscodeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.' });
    return;
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = hashPasscode(parsed.data.password, salt).toString('hex');
  claimedPasscodeSalt = salt;
  claimedPasscodeHash = derived;
  res.json({
    token: signAdminSessionToken(),
    expiresInMs: ADMIN_TOKEN_TTL_MS,
  });
});

app.post('/api/admin/verify-passcode', (req: Request, res: Response) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkRateLimit(clientIp)) {
    res.status(429).json({ error: 'تم تجاوز عدد المحاولات المسموح بها. حاول بعد 10 دقائق.' });
    return;
  }
  if (getEnvAdminPasscode().length === 0 && claimedPasscodeHash === null) {
    res.status(409).json({ error: 'لم يتم تعيين كلمة مرور الإدارة بعد.' });
    return;
  }
  const parsed = PasscodeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'كلمة المرور غير صالحة.' });
    return;
  }
  if (!verifyPasscodeMatch(parsed.data.password)) {
    res.status(401).json({ error: 'كلمة مرور الإدارة غير صحيحة.' });
    return;
  }
  passcodeAttempts.delete(clientIp);
  res.json({
    token: signAdminSessionToken(),
    expiresInMs: ADMIN_TOKEN_TTL_MS,
  });
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Baseera Al-Kaff server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
