# Self-Healing Bot 🤖🩹

Bu proje, test başarısızlıklarını (CI/CD pipeline'larında) otomatik olarak analiz eden, kök nedenleri belirleyen ve olası düzeltmeleri (fix suggestions) bir Pull Request olarak sunan yapay zeka destekli bir bottur.

## 🚀 Özellikler

*   **Otomatik Hata Analizi:** Test loglarını tarayarak hataları tespit eder.
*   **Akıllı Kategorizasyon:** Hataları türlerine göre sınıflandırır (Syntax, Reference, Type, Test Assertion).
*   **Güven Skoru (Confidence Score):** Yalnızca belirli bir güven eşiğinin (%80) üzerindeki düzeltmeleri uygular.
*   **Rate Limiting:** API çağrılarını sınırlar (dakikada max 3 istek) böylece maliyet ve limit aşımını önler.
*   **Otomatik PR:** Geçerli bir çözüm bulunduğunda otomatik olarak yeni bir branch ve Pull Request oluşturur.

## 📂 Proje Yapısı

```
self_healing_bot/
├── .github/
│   └── workflows/
│       └── autofix.yml    # GitHub Actions workflow tanımı
├── src/
│   ├── AutoFixBot.ts      # Ana bot sınıfı ve mantığı
│   └── index.ts           # Uygulama giriş noktası
├── package.json           # Proje bağımlılıkları ve scriptler
├── tsconfig.json          # TypeScript yapılandırması
└── README.md              # Proje dokümantasyonu
```

## 🛠️ Kurulum

1.  Projeyi klonlayın ve dizine gidin:
    ```bash
    cd self_healing_bot
    ```

2.  Bağımlılıkları yükleyin:
    ```bash
    npm install
    ```

3.  Ortam değişkenlerini ayarlayın (`.env` dosyası veya CI ortamı):
    *   `OPENAI_API_KEY`: AI analizi için gerekli API anahtarı.
    *   `GITHUB_TOKEN`: PR oluşturmak için gerekli GitHub token'ı (GitHub Actions'da otomatiktir).

## 🏃‍♂️ Kullanım

Botu manuel olarak çalıştırmak için:

```bash
npm start
```

### GitHub Actions Entegrasyonu

Proje, `.github/workflows/autofix.yml` dosyası ile birlikte gelir. Bu workflow, testler başarısız olduğunda otomatik olarak tetiklenecek şekilde yapılandırılabilir.

Varsayılan olarak `workflow_run` eventi kullanılır, yani "Run Tests" adlı bir workflow tamamlandığında (ve başarısız olduğunda) bu bot devreye girer.

## 🧠 Nasıl Çalışır?

1.  **Analiz:** Test çıktılarını (logları) okur.
2.  **Kategorizasyon:** Hatayı `SyntaxError`, `ReferenceError` vb. olarak sınıflandırır.
3.  **Prompt Oluşturma:** Hata türüne özel optimize edilmiş bir AI prompt'u hazırlar.
4.  **Çözüm Üretme:** AI modelinden çözüm önerisi alır.
5.  **Uygulama & PR:** Güven skoru yüksekse (%80+), kodu düzeltir ve PR açar.

## 📝 Lisans

Bu proje ISC lisansı ile lisanslanmıştır.
