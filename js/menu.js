// Menú inicial de La Casa del Buen Café (tomado de Menu_Poncho_organizado.docx).
// Solo se usa la primera vez que se abre la caja. Después, los precios se
// cambian desde la pestaña "Menú" dentro de la app (como administrador).
window.MENU_INICIAL = {
  categorias: [
    { id: "calientes", nombre: "Cafés calientes", icono: "☕" },
    { id: "otras", nombre: "Otras bebidas", icono: "🫖" },
    { id: "filtrado", nombre: "Métodos de filtrado", icono: "⚗️" },
    { id: "frias", nombre: "Jugos y granizados", icono: "🧋" },
    { id: "refrescantes", nombre: "Refrescantes", icono: "🍋" },
    { id: "cervezas", nombre: "Cervezas y shots", icono: "🍺" },
    { id: "helados", nombre: "Helados", icono: "🍨" },
    { id: "sanduches", nombre: "Sándwiches", icono: "🥪" },
    { id: "tortas", nombre: "Tortas y galletas", icono: "🍰" },
    { id: "salados", nombre: "Salados", icono: "🥟" },
    { id: "promos", nombre: "Promociones", icono: "🦋" },
    { id: "extras", nombre: "Adiciones", icono: "➕" }
  ],
  productos: [
    // ---- Cafés calientes
    { cat: "calientes", nombre: "Americano", opciones: [["Sencillo", 6000], ["Doble", 7000]] },
    { cat: "calientes", nombre: "Americano de la Finca", precio: 10000, titulo: "Especia", opciones: [["Canela"], ["Clavos"], ["Anís"]] },
    { cat: "calientes", nombre: "Americano Vainilla", precio: 9000 },
    { cat: "calientes", nombre: "Americano Amaretto", precio: 9000 },
    { cat: "calientes", nombre: "Americano Caramelo", precio: 9000 },
    { cat: "calientes", nombre: "Americano Macadamia", precio: 9000 },
    { cat: "calientes", nombre: "Americano Crema irlandesa", precio: 9000 },
    { cat: "calientes", nombre: "Americano Whisky", precio: 10000 },
    { cat: "calientes", nombre: "Americano Doble anís", precio: 9000 },
    { cat: "calientes", nombre: "Expresso", opciones: [["Sencillo", 6000], ["Doble", 7000]] },
    { cat: "calientes", nombre: "Cappuccino", opciones: [["Caliente", 9000], ["Frío", 11000]] },
    { cat: "calientes", nombre: "Cappuccino Vainilla", opciones: [["Caliente", 12000], ["Frío", 13000]] },
    { cat: "calientes", nombre: "Cappuccino Amaretto", opciones: [["Caliente", 12000], ["Frío", 13000]] },
    { cat: "calientes", nombre: "Cappuccino Caramelo", opciones: [["Caliente", 12000], ["Frío", 13000]] },
    { cat: "calientes", nombre: "Cappuccino Macadamia", opciones: [["Caliente", 12000], ["Frío", 13000]] },
    { cat: "calientes", nombre: "Cappuccino Crema irlandesa", opciones: [["Caliente", 12000], ["Frío", 13000]] },
    { cat: "calientes", nombre: "Cappuccino Whisky", opciones: [["Caliente", 12000], ["Frío", 13000]] },
    { cat: "calientes", nombre: "Cappuccino Doble anís", opciones: [["Caliente", 12000], ["Frío", 13000]] },

    // ---- Otras bebidas
    { cat: "otras", nombre: "Aguapanela", precio: 5000 },
    { cat: "otras", nombre: "Chocolate", precio: 8000 },
    { cat: "otras", nombre: "Bombón", precio: 10000, titulo: "Preparación", opciones: [["Espresso + leche condensada"], ["Espresso + espuma de leche"]] },
    { cat: "otras", nombre: "Milo", precio: 10000 },
    { cat: "otras", nombre: "Latte", precio: 10000 },
    { cat: "otras", nombre: "Té chai", precio: 10000 },
    { cat: "otras", nombre: "Mocha", precio: 10000 },
    { cat: "otras", nombre: "Macchiato", precio: 8000 },
    { cat: "otras", nombre: "Aromática sencilla", precio: 3000 },
    { cat: "otras", nombre: "Aromática de frutas", precio: 10000 },

    // ---- Métodos de filtrado
    { cat: "filtrado", nombre: "Chemex", opciones: [["3 tazas", 18000], ["6 tazas", 25000]] },
    { cat: "filtrado", nombre: "Dripper", opciones: [["3 tazas", 18000], ["6 tazas", 25000]] },
    { cat: "filtrado", nombre: "Aeropress", opciones: [["3 tazas", 18000], ["6 tazas", 18000]] },
    { cat: "filtrado", nombre: "Ice Coffee", opciones: [["3 tazas", 18000], ["6 tazas", 0]] },
    { cat: "filtrado", nombre: "Syphon", opciones: [["3 tazas", 22000]] },
    { cat: "filtrado", nombre: "Café del Huila (libra y media)", precio: 0, titulo: "Presentación", opciones: [["En grano"], ["Molido"]] },

    // ---- Jugos y granizados
    { cat: "frias", nombre: "Jugo natural en agua", precio: 7000, titulo: "Sabor", opciones: [["Mora"], ["Cholupa"], ["Maracuyá"], ["Guanábana"], ["Lulo"], ["Mango"], ["Fresa"]] },
    { cat: "frias", nombre: "Jugo natural en leche", precio: 10000, titulo: "Sabor", opciones: [["Mora"], ["Cholupa"], ["Maracuyá"], ["Guanábana"], ["Lulo"], ["Mango"], ["Fresa"]] },
    { cat: "frias", nombre: "Granizado de café", precio: 14000 },
    { cat: "frias", nombre: "Granizado de vainilla", precio: 16000 },
    { cat: "frias", nombre: "Granizado de amaretto", precio: 16000 },
    { cat: "frias", nombre: "Granizado de caramelo", precio: 16000 },
    { cat: "frias", nombre: "Granizado de macadamia", precio: 16000 },
    { cat: "frias", nombre: "Granizado de crema irlandesa", precio: 16000 },
    { cat: "frias", nombre: "Granizado de whisky", precio: 16000 },
    { cat: "frias", nombre: "Granizado de doble anís", precio: 16000 },
    { cat: "frias", nombre: "Granizado de Oreo", precio: 16000 },
    { cat: "frias", nombre: "Granizado de brownie", precio: 16000 },

    // ---- Refrescantes
    { cat: "refrescantes", nombre: "Limonada natural", precio: 6000 },
    { cat: "refrescantes", nombre: "Limonada de coco", precio: 12000 },
    { cat: "refrescantes", nombre: "Limonada de café", precio: 10000 },
    { cat: "refrescantes", nombre: "Limonada cerezada", precio: 12000 },
    { cat: "refrescantes", nombre: "Limonada de frutos rojos", precio: 10000 },
    { cat: "refrescantes", nombre: "Limonada de hierbabuena", precio: 12000 },
    { cat: "refrescantes", nombre: "Smoothie tropical", precio: 14000, titulo: "Fruta", opciones: [["Piña"], ["Maracuyá"], ["Mango"]] },
    { cat: "refrescantes", nombre: "Smoothie frutos rojos", precio: 14000, titulo: "Fruta", opciones: [["Uva"], ["Fresa"], ["Mora"]] },
    { cat: "refrescantes", nombre: "Soda", precio: 6000 },
    { cat: "refrescantes", nombre: "Soda de la casa", precio: 15000 },
    { cat: "refrescantes", nombre: "Soda italiana", precio: 12000 },
    { cat: "refrescantes", nombre: "Coca-Cola", precio: 6000 },
    { cat: "refrescantes", nombre: "Ginger", precio: 6000 },
    { cat: "refrescantes", nombre: "Agua", precio: 4000 },
    { cat: "refrescantes", nombre: "Speed Max", precio: 4000 },
    { cat: "refrescantes", nombre: "Hatsu", precio: 12000 },
    { cat: "refrescantes", nombre: "Mr. Tea", precio: 6000 },

    // ---- Cervezas y shots
    { cat: "cervezas", nombre: "Heineken", precio: 9000 },
    { cat: "cervezas", nombre: "Águila negra", precio: 5000 },
    { cat: "cervezas", nombre: "Águila Light", precio: 6000 },
    { cat: "cervezas", nombre: "Costeña", precio: 4000 },
    { cat: "cervezas", nombre: "Club Colombia", precio: 8000 },
    { cat: "cervezas", nombre: "Corona", precio: 12000 },
    { cat: "cervezas", nombre: "Coronita", precio: 7000 },
    { cat: "cervezas", nombre: "Budweiser", precio: 7000 },
    { cat: "cervezas", nombre: "Tres Cordilleras", precio: 12000, titulo: "Estilo", opciones: [["Negra"], ["Rosada"], ["Mulata"], ["Mestiza"], ["Blanca"]] },
    { cat: "cervezas", nombre: "Stella Artois", precio: 8000 },
    { cat: "cervezas", nombre: "Smirnoff", precio: 13000 },
    { cat: "cervezas", nombre: "Shot de aguardiente", precio: 5000 },
    { cat: "cervezas", nombre: "Shot de whisky", precio: 8000 },

    // ---- Helados
    { cat: "helados", nombre: "Affogato", precio: 15000 },
    { cat: "helados", nombre: "Torta con helado", precio: 15000 },

    // ---- Sándwiches
    { cat: "sanduches", nombre: "Sándwich Submarino", precio: 13000 },
    { cat: "sanduches", nombre: "Sándwich de Jamón", precio: 12000 },
    { cat: "sanduches", nombre: "Sándwich de Atún", precio: 14000 },

    // ---- Tortas y galletas
    { cat: "tortas", nombre: "Torta", precio: 7000, titulo: "Sabor", opciones: [["Chocolate"], ["Red Velvet"], ["Zanahoria"], ["Amapola"], ["Coco"], ["Café"], ["Naranja"]] },
    { cat: "tortas", nombre: "Torta de achira", precio: 8000 },
    { cat: "tortas", nombre: "Cheesecake", precio: 10000 },
    { cat: "tortas", nombre: "Galleta de almendras", precio: 10000 },
    { cat: "tortas", nombre: "Galleta bocadillo y queso", precio: 10000 },
    { cat: "tortas", nombre: "Galleta pistacho-chocolate", precio: 10000 },
    { cat: "tortas", nombre: "Galleta integral de avena", precio: 4000 },
    { cat: "tortas", nombre: "Bizcocho grande", precio: 6000 },
    { cat: "tortas", nombre: "Bizcocho pequeño", precio: 4000, titulo: "Tipo", opciones: [["Achira"], ["Cuajada"]] },

    // ---- Salados
    { cat: "salados", nombre: "Kibbe", precio: 8000 },
    { cat: "salados", nombre: "Empanada", precio: 7000, titulo: "Relleno", opciones: [["Carne"], ["Mixta"], ["Pollo"]] },
    { cat: "salados", nombre: "Platanitos", precio: 4000, titulo: "Tipo", opciones: [["Verdes"], ["Maduros"], ["Combinado"]] },
    { cat: "salados", nombre: "Papas", precio: 4000 },

    // ---- Promociones
    { cat: "promos", nombre: "Frappé de café 2x1 (jueves)", precio: 20000 },
    { cat: "promos", nombre: "2 cheesecakes", precio: 18000 },
    { cat: "promos", nombre: "Combo Submarino + gaseosa (lun/mié)", precio: 16000 },
    { cat: "promos", nombre: "Combo Jamón + gaseosa (lun/mié)", precio: 16000 },
    { cat: "promos", nombre: "Combo Atún + gaseosa (lun/mié)", precio: 20000 },
    { cat: "promos", nombre: "2 cheesecakes + 2 cappuccinos", precio: 30000 },

    // ---- Adiciones
    { cat: "extras", nombre: "Adición michelada", precio: 2000 },
    { cat: "extras", nombre: "Desechable", precio: 1000 }
  ]
};
