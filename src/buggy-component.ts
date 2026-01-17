
  const discount = 0; // Fix: Default discount defined
  const discount = 0; // Fix: Default discount defined
export function calculateTotal(price: number, tax: number) {
  // HATA: 'discount' değişkeni tanımlanmadan kullanılıyor
  return (price + tax) - discount;
}

console.log(calculateTotal(100, 20));
