
import fs from 'fs/promises';
import path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

// --- TİP TANIMLAMALARI ---

/**
 * AI tarafından önerilen düzeltme yapısı.
 */
interface FixSuggestion {
  originalError: string;
  rootCause: string;
  confidenceScore: number;
  patch: string; // Unified diff formatında
  filePath?: string;
  category: ErrorCategory;
}

/**
 * Hata kategorileri.
 */
enum ErrorCategory {
  SYNTAX = 'CATEGORY_SYNTAX',
  REFERENCE = 'CATEGORY_REFERENCE',
  TYPE = 'CATEGORY_TYPE',
  TEST = 'CATEGORY_TEST',
  UNKNOWN = 'CATEGORY_UNKNOWN'
}

/**
 * Bot yapılandırma seçenekleri.
 */
interface BotConfig {
  maxRetries: number;
  minConfidence: number;
  rateLimitPerMinute: number;
}

// --- ANA SINIF ---

/**
 * Test hatalarını otomatik analiz edip düzelten bot.
 */
export class AutoFixBot {
  private config: BotConfig;
  private requestTimestamps: number[] = [];

  constructor() {
    this.config = {
      maxRetries: 3,
      minConfidence: 80,
      rateLimitPerMinute: 3
    };
  }

  /**
   * Hata logunu analiz eder ve bir düzeltme önerisi döndürür.
   * @param log - Test çalıştırma logu (string)
   * @returns FixSuggestion objesi
   */
  public async analyzeTestFailure(log: string): Promise<FixSuggestion> {
    try {
      const category = this.categorizeError(log);
      const codeSnippet = await this.extractRelevantCode(log); // Basitleştirilmiş implementasyon
      const prompt = this.generatePrompt(category, log, codeSnippet);

      // Rate limit kontrolü
      await this.checkRateLimit();

      let attempts = 0;
      let lastError: Error | null = null;

      while (attempts < this.config.maxRetries) {
        attempts++;
        try {
          console.log(`[Analiz] Deneme ${attempts}/${this.config.maxRetries}...`);
          
          // Mock AI çağrısı (Gerçek senaryoda OpenAI API buraya bağlanır)
          const aiResponse = await this.callAIModel(prompt);
          const suggestion = this.parseAIResponse(aiResponse, log, category);

          if (suggestion.confidenceScore >= this.config.minConfidence) {
            return suggestion;
          }

          console.warn(`[Analiz] Güven skoru yetersiz (%${suggestion.confidenceScore}). Tekrar deneniyor...`);
          
        } catch (error) {
          console.error(`[Analiz] Deneme ${attempts} başarısız:`, error);
          lastError = error as Error;
        }
        
        // Retry öncesi kısa bekleme (backoff)
        if (attempts < this.config.maxRetries) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }

      throw new Error(`Analiz ${this.config.maxRetries} deneme sonucunda başarısız oldu. Son hata: ${lastError?.message || 'Yetersiz güven skoru'}`);

    } catch (error) {
      console.error('Analiz sırasında hata oluştu:', error);
      throw error;
    }
  }

  /**
   * Önerilen düzeltmeyi dosyaya uygular.
   * @param suggestion - Uygulanacak düzeltme önerisi
   */
  public async applyFix(suggestion: FixSuggestion): Promise<void> {
    if (!suggestion.filePath || suggestion.patch === 'ÇÖZÜLEMEZ') {
      console.warn('Uygulanabilir bir düzeltme yok.');
      return;
    }

    try {
      console.log(`[Apply] Düzeltme uygulanıyor: ${suggestion.filePath}`);
      
      const fullPath = path.resolve(process.cwd(), suggestion.filePath);
      const fileContent = await fs.readFile(fullPath, 'utf-8');
      
      const newContent = this.applyUnifiedPatch(fileContent, suggestion.patch);
      
      if (newContent === fileContent) {
        console.warn('Patch uygulanamadı veya içerik değişmedi.');
        return;
      }

      await fs.writeFile(fullPath, newContent, 'utf-8');
      console.log('[Apply] Dosya başarıyla güncellendi.');

    } catch (error) {
      console.error('Düzeltme uygulanırken hata:', error);
      throw error;
    }
  }

  /**
   * Basit Unified Diff uygulayıcı.
   * Not: Karmaşık diff'ler için 'diff' veya 'patch-package' kütüphaneleri önerilir.
   * Bu implementasyon temel satır değişimlerini destekler.
   */
  private applyUnifiedPatch(originalContent: string, patch: string): string {
    const lines = originalContent.split('\n');
    const patchLines = patch.split('\n');
    let result = [...lines];
    
    // Basit regex ile @@ -oldStart,oldCount +newStart,newCount @@ yakala
    // Örnek: @@ -2,1 +2,1 @@
    const chunkHeaderRegex = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;
    
    let currentLineIndex = 0;
    let offset = 0;

    for (let i = 0; i < patchLines.length; i++) {
      const line = patchLines[i];
      const match = line.match(chunkHeaderRegex);

      if (match) {
        // Chunk başlangıcı
        const oldStart = parseInt(match[1], 10) - 1; // 0-indexed
        currentLineIndex = oldStart;
        continue;
      }

      if (line.startsWith('-')) {
        // Silinecek satır
        // Orijinal dosyadan bir satır eksildiği için 'offset' azalır.
        // Orijinal satır işlendiği için 'currentLineIndex' artar.
        result.splice(currentLineIndex + offset, 1);
        offset--; 
        currentLineIndex++;
      } else if (line.startsWith('+')) {
        // Eklenecek satır
        // Yeni bir satır eklendiği için 'offset' artar.
        // Orijinal dosyadan satır tüketilmediği için 'currentLineIndex' DEĞİŞMEZ.
        const newLine = line.substring(1); // '+' işaretini kaldır
        result.splice(currentLineIndex + offset, 0, newLine);
        offset++; 
      } else if (line.startsWith(' ')) {
        // Değişmeyen satır (context)
        currentLineIndex++;
      }
    }

    return result.join('\n');
  }

  /**
   * Değişiklikler için yeni bir Pull Request oluşturur.
   * @param branchName - Oluşturulacak branch adı
   */
  public async createPullRequest(branchName: string): Promise<void> {
    try {
      console.log(`[Git] Branch oluşturuluyor: ${branchName}`);
      await execAsync(`git checkout -b ${branchName}`);
      
      console.log('[Git] Dosyalar ekleniyor...');
      await execAsync('git add .');
      
      console.log('[Git] Commit oluşturuluyor...');
      await execAsync('git commit -m "fix: Auto-fix test failure based on AI analysis"');
      
      console.log('[Git] Push işlemi (Simüle ediliyor)...');
      // await execAsync(`git push -u origin ${branchName}`);
      
      console.log('[GitHub] PR oluşturuluyor (gh cli kullanılarak)...');
      // await execAsync(`gh pr create --title "fix: Automated Test Fix" --body "AI tarafından tespit edilen hata düzeltildi." --head ${branchName} --base main`);

    } catch (error) {
      console.error('PR oluşturma hatası:', error);
      throw error;
    }
  }

  // --- YARDIMCI METODLAR ---

  /**
   * Hata loguna göre kategoriyi belirler.
   */
  private categorizeError(log: string): ErrorCategory {
    if (log.includes('SyntaxError')) return ErrorCategory.SYNTAX;
    if (log.includes('is not defined')) return ErrorCategory.REFERENCE;
    if (log.includes('TypeError')) return ErrorCategory.TYPE;
    if (log.includes('Expected') && log.includes('Received')) return ErrorCategory.TEST;
    return ErrorCategory.UNKNOWN;
  }

  /**
   * Kategoriye özel prompt oluşturur.
   */
  private generatePrompt(category: ErrorCategory, log: string, codeSnippet: string): string {
    const basePrompt = `
Sen bir test otomasyon uzmanısın. Aşağıdaki hatayı analiz et ve düzeltme öner.

HATA:
${log}

KOD BAĞLAMI:
${codeSnippet}

ANALİZ FORMATI:
1. KÖK NEDEN: Hatanın asıl kaynağı (1-2 cümle)
2. GÜVEN SKORU: %0-100 arası ne kadar eminsin (Sadece sayıyı ver)
3. DÜZELTME: Unified diff formatında veya "ÇÖZÜLEMEZ"
4. ALTERNATİF: Eğer birden fazla çözüm varsa kısa liste

KURALLAR:
- Mevcut kod stilini bozma
- Yeni dependency ekleme
- Sadece minimum değişiklik yap
- Diğer testleri etkileme
`;

    let specificInstruction = '';
    switch (category) {
      case ErrorCategory.SYNTAX:
        specificInstruction = 'ODAK NOKTASI: Eksik parantez, noktalı virgül veya yanlış syntax kullanımını kontrol et.';
        break;
      case ErrorCategory.REFERENCE:
        specificInstruction = 'ODAK NOKTASI: Tanımsız değişkenleri veya import hatalarını kontrol et.';
        break;
      case ErrorCategory.TYPE:
        specificInstruction = 'ODAK NOKTASI: Yanlış veri tipi kullanımlarını veya null/undefined erişimlerini kontrol et.';
        break;
      case ErrorCategory.TEST:
        specificInstruction = 'ODAK NOKTASI: Test beklentisi (expected) ile gerçek değer (received) arasındaki farkı ve test mantığını incele.';
        break;
    }

    return `${basePrompt}\nEK TALİMATLAR:\n${specificInstruction}`;
  }

  /**
   * API Rate Limit kontrolü (Dakikada 3 istek).
   */
  private async checkRateLimit(): Promise<void> {
    const now = Date.now();
    // Son 1 dakikadaki istekleri filtrele
    this.requestTimestamps = this.requestTimestamps.filter(t => now - t < 60000);

    if (this.requestTimestamps.length >= this.config.rateLimitPerMinute) {
      const oldestRequest = this.requestTimestamps[0];
      const waitTime = 60000 - (now - oldestRequest);
      console.warn(`Rate limit aşıldı. ${Math.ceil(waitTime / 1000)} saniye bekleniyor...`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    this.requestTimestamps.push(Date.now());
  }

  /**
   * Logdan dosya yolunu ve ilgili kod parçasını çıkarmaya çalışır.
   */
  private async extractRelevantCode(log: string): Promise<string> {
    // Regex ile dosya yolu yakalama (Örn: src/components/Button.test.tsx:15:23)
    // Basit bir regex kullanıyoruz, proje yapısına göre özelleştirilebilir.
    const match = log.match(/((?:src|test)\/[a-zA-Z0-9_\-\/]+\.ts[x]?):(\d+)/);
    
    if (match) {
      const filePath = match[1];
      const lineNumber = parseInt(match[2], 10);
      
      try {
        // Dosyanın varlığını kontrol et ve oku
        const fullPath = path.resolve(process.cwd(), filePath);
        const fileContent = await fs.readFile(fullPath, 'utf-8');
        const lines = fileContent.split('\n');

        // Hatanın olduğu satırın çevresinden +/- 5 satır al
        const startLine = Math.max(0, lineNumber - 6);
        const endLine = Math.min(lines.length, lineNumber + 5);
        
        const snippet = lines
          .slice(startLine, endLine)
          .map((line, index) => {
            const currentLineNo = startLine + index + 1;
            const prefix = currentLineNo === lineNumber ? '>> ' : '   ';
            return `${prefix}${currentLineNo}| ${line}`;
          })
          .join('\n');

        return `Dosya: ${filePath}\n---\n${snippet}\n---`;
      } catch (error) {
        console.warn(`Kod bağlamı okunurken hata: ${filePath}`, error);
        return `Dosya okunamadı: ${filePath}`;
      }
    }
    return 'Log içinde dosya yolu bulunamadı.';
  }

  /**
   * Mock AI servisi.
   */
  private async callAIModel(prompt: string): Promise<string> {
    // console.log('AI Prompt gönderiliyor:', prompt);
    
    // DEMO SENARYOSU: buggy-component.ts içindeki hatayı tespit edersek
    if (prompt.includes('buggy-component.ts') && prompt.includes('discount is not defined')) {
      return `
1. KÖK NEDEN: 'discount' değişkeni fonksiyon içinde veya parametre olarak tanımlanmamış ancak hesaplamada kullanılıyor.
2. GÜVEN SKORU: 95
3. DÜZELTME: 
@@ -1,4 +1,5 @@
 export function calculateTotal(price: number, tax: number) {
+  const discount = 0; // Fix: Default discount defined
   // HATA: 'discount' değişkeni tanımlanmadan kullanılıyor
   return (price + tax) - discount;
 }
4. ALTERNATİF: Parametre olarak eklenebilir.
      `;
    }

    // Varsayılan cevap (Diğer durumlar için)
    return `
1. KÖK NEDEN: Bilinmeyen hata.
2. GÜVEN SKORU: 50
3. DÜZELTME: ÇÖZÜLEMEZ
4. ALTERNATİF: Manuel inceleme gerekli.
    `;
  }

  /**
   * AI cevabını parse eder.
   */
  private parseAIResponse(response: string, originalLog: string, category: ErrorCategory): FixSuggestion {
    const confidenceMatch = response.match(/GÜVEN SKORU:\s*(\d+)/i);
    const score = confidenceMatch ? parseInt(confidenceMatch[1], 10) : 0;
    
    // Logdan dosya yolunu dinamik olarak bul
    // Öncelik: Stack trace içinde satır numarasıyla belirtilen dosya (örn: src/buggy-component.ts:3:27)
    // Bu, test dosyasının kendisi yerine hatanın olduğu kaynak dosyayı bulmayı sağlar.
    const stackTraceMatch = originalLog.match(/((?:src|test)\/[a-zA-Z0-9_\-\/]+\.ts[x]?):(\d+)/);
    
    // Eğer stack trace bulunamazsa, genel dosya araması yap (fallback)
    const fileMatch = stackTraceMatch || originalLog.match(/((?:src|test)\/[a-zA-Z0-9_\-\/]+\.ts[x]?)/);
    const detectedFile = fileMatch ? fileMatch[1] : undefined;

    return {
      originalError: originalLog,
      rootCause: 'AI tarafından analiz edildi.',
      confidenceScore: score,
      patch: response.split('3. DÜZELTME:')[1]?.split('4. ALTERNATİF:')[0]?.trim() || 'ÇÖZÜLEMEZ',
      category: category,
      filePath: detectedFile // Artık dinamik
    };
  }
}
