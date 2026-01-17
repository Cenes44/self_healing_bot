
import { AutoFixBot } from './AutoFixBot';

async function main() {
  const bot = new AutoFixBot();
  
  // Örnek: Gerçek senaryoda bu log bir dosyadan okunur veya GitHub Action artifacts'den alınır.
  // ReferenceError simülasyonu
  const sampleErrorLog = `
    FAIL src/buggy-component.test.ts
    ReferenceError: discount is not defined
      at calculateTotal (src/buggy-component.ts:3:27)
      at Object.<anonymous> (src/buggy-component.ts:6:13)
  `;

  console.log('Bot başlatıldı. Hata analizi yapılıyor...');
  
  try {
    const suggestion = await bot.analyzeTestFailure(sampleErrorLog);
    
    console.log('Analiz tamamlandı.');
    console.log(`Güven Skoru: %${suggestion.confidenceScore}`);
    console.log(`Kategori: ${suggestion.category}`);
    
    if (suggestion.confidenceScore >= 80) {
      await bot.applyFix(suggestion);
      
      const branchName = `fix/autofix-${Date.now()}`;
      await bot.createPullRequest(branchName);
    } else {
      console.log('Güven skoru düşük olduğu için işlem yapılmadı.');
    }
    
  } catch (error) {
    console.error('Bot çalışırken bir hata oluştu:', error);
    process.exit(1);
  }
}

main();
