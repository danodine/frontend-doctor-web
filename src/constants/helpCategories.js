export const helpCategories = [
  {
    slug: "inicio",
    title: "Inicio",
    icon: "home",
    desc: "Visión general del panel principal y acceso rápido a tus funciones.",
    pageTitle: "Ayuda: Uso del Inicio - HeiDoctor",
    heroTitle: "Domina tu Panel de Inicio",
    heroDescription:
      "La sección de Inicio es el centro de control de tu práctica diaria. Aquí gestionas tu tiempo, tus clínicas y la atención inmediata de tus pacientes.",
    quickTipTitle: "Consejo Rápido",
    quickTipText:
      "Usa los atajos de teclado para navegar más rápido entre días del calendario.",
    sections: [
      {
        title: "Selector de Clínicas y Calendario",
        description:
          "Al ingresar, verás el Calendario Médico integrado. Esta es tu herramienta principal para visualizar la carga de trabajo del día y de la semana.",
        items: [
          "Haz clic en los círculos para cambiar de sucursal.",
          "Cada sede filtra instantáneamente el calendario.",
          "Podrás ver solo las citas de esa ubicación.",
        ],
      },
      {
        title: "Funciones del Calendario",
        description: "Gestión integral de tu agenda médica.",
        bullets: [
          {
            label: "Vistas Flexibles",
            text: "Alterna entre vista diaria, semanal o mensual desde el botón de la esquina superior derecha.",
          },
          {
            label: "Nueva Cita",
            text: "Haz clic en cualquier espacio vacío para abrir el formulario de agendamiento rápido.",
          },
          {
            label: "Detalles",
            text: "Un solo clic sobre una cita existente despliega el resumen del motivo de consulta.",
          },
          {
            label: "Cancelar",
            text: "Usa el icono de papelera dentro de los detalles para liberar el espacio de consulta.",
          },
        ],
      },
      {
        title: "Acceso Rápido a Pacientes",
        description:
          "Información crítica al alcance de un clic. Desde cada bloque de cita en el calendario, puedes acceder a:",
        tags: ["Contacto Directo", "Última Nota", "Alergias", "Expediente"],
      },
    ],
  },

  {
    slug: "citas",
    title: "Citas",
    icon: "calendar_month",
    desc: "Gestión de agenda, recordatorios y cancelaciones.",
    pageTitle: "Ayuda: Uso de Citas - HeiDoctor",
    heroTitle: "Domina tu Gestión de Citas",
    heroDescription:
      "Optimiza tu flujo de trabajo médico. Aquí podrás controlar agendas, organizar pacientes y gestionar cancelaciones con total precisión y rapidez.",
    quickTipTitle: "Consejo Rápido",
    quickTipText:
      "Usa el botón derecho del ratón sobre una cita para acceder a un menú rápido de edición.",
    sections: [
      {
        title: "Buscador y Filtros",
        description:
          "La barra de búsqueda superior permite localizar pacientes por Nombre, DNI o Teléfono de forma instantánea.",
        items: [
          "Utiliza los círculos de colores para alternar entre sucursales.",
          "Los filtros se aplican en tiempo real.",
        ],
      },
      {
        title: "Funciones de la Agenda",
        description: "Gestión integral de tus citas.",
        bullets: [
          {
            label: "Vistas",
            text: "Alterna entre vista diaria, semanal o mensual.",
          },
          {
            label: "Nueva Cita",
            text: "Haz clic en un espacio vacío para crear una cita.",
          },
          {
            label: "Detalles",
            text: "Consulta información completa con un solo clic.",
          },
          {
            label: "Cancelar",
            text: "Gestiona cancelaciones con notificación automática.",
          },
        ],
      },
      {
        title: "Acceso Rápido",
        tags: ["Contacto Directo", "Última Nota", "Alergias", "Expediente"],
      },
    ],
  },

  {
    slug: "videollamadas",
    title: "Videollamadas",
    icon: "videocam",
    desc: "Configuración de cámara, audio y resolución de problemas técnicos.",
    pageTitle: "Ayuda: Uso de Videollamadas - HeiDoctor",
    heroTitle: "Domina tus Videollamadas",
    heroDescription:
      "Aprende a iniciar consultas virtuales, configurar cámara y audio, y resolver incidencias técnicas para ofrecer una atención fluida y profesional.",
    quickTipTitle: "Consejo Rápido",
    quickTipText:
      "Verifica cámara, micrófono y conexión antes de comenzar cada consulta para evitar interrupciones.",
    sections: [
      {
        title: "Inicio de Videollamadas",
        description:
          "Accede rápidamente a tus consultas virtuales desde la agenda o desde el perfil del paciente. El sistema te permite iniciar la sesión con un solo clic.",
        items: [
          "Inicia la videollamada desde la cita programada.",
          "Confirma que el paciente esté conectado antes de comenzar.",
          "Revisa el estado de cámara y micrófono antes de entrar.",
        ],
      },
      {
        title: "Configuración Técnica",
        description:
          "Ajusta tus dispositivos para garantizar una consulta estable y con buena calidad de audio y video.",
        bullets: [
          {
            label: "Cámara",
            text: "Comprueba que la cámara esté habilitada y bien encuadrada antes de iniciar.",
          },
          {
            label: "Micrófono",
            text: "Selecciona el micrófono correcto y verifica que el volumen sea adecuado.",
          },
          {
            label: "Audio",
            text: "Prueba tus altavoces o auriculares para escuchar con claridad.",
          },
          {
            label: "Conexión",
            text: "Usa una red estable para evitar cortes o retrasos durante la consulta.",
          },
        ],
      },
      {
        title: "Acciones Rápidas",
        description:
          "Durante la consulta puedes realizar funciones esenciales sin salir de la videollamada.",
        tags: [
          "Silenciar",
          "Activar Cámara",
          "Compartir Pantalla",
          "Finalizar Llamada",
        ],
      },
    ],
  },

  {
    slug: "chat",
    title: "Chat",
    icon: "sms",
    desc: "Comunicación segura con pacientes.",
    pageTitle: "Ayuda: Uso del Chat - HeiDoctor",
    heroTitle: "Domina tu Chat",
    heroDescription:
      "Mantén una comunicación fluida y segura con tus pacientes en tiempo real. Resuelve dudas y haz seguimiento de forma eficiente.",
    quickTipTitle: "Consejo Rápido",
    quickTipText:
      "Utiliza etiquetas para priorizar mensajes urgentes y mejorar el tiempo de respuesta.",
    sections: [
      {
        title: "Iniciar y Gestionar Chats",
        description: "",
        items: [
          "Inicia nuevas conversaciones desde el botón superior.",
          "Selecciona pacientes desde tu base de datos.",
        ],
      },
      {
        title: "Historial de Mensajes",
        description: "Todas las conversaciones se guardan automáticamente.",
      },
      {
        title: "Organización y Cierre",
        description:
          "Cierra conversaciones activas o archívalas para mantener orden.",
      },
      {
        title: "Funciones del Chat",
        tags: ["Nuevo Chat", "Cerrar Chat", "Buscar", "Adjuntar"],
      },
    ],
  },

  {
    slug: "notificaciones",
    title: "Notificaciones",
    icon: "notifications",
    desc: "Configuración de alertas y avisos.",
    pageTitle: "Ayuda: Notificaciones - HeiDoctor",
    heroTitle: "Domina tus Notificaciones",
    heroDescription:
      "Configura alertas en tiempo real para no perder ninguna actualización importante.",
    quickTipTitle: "Consejo Rápido",
    quickTipText: "Configura recordatorios de videollamada con antelación.",
    sections: [
      {
        title: "Configuración de Alertas",
        description: "Aprende a priorizar eventos para optimizar la respuesta.",
        tags: [
          "Eventos Críticos",
          "Horarios de Alerta",
          "Filtros VIP",
          "Recordatorios",
        ],
      },
      {
        title: "Canales en Tiempo Real",
        bullets: [
          { label: "Push", text: "Recibe alertas en navegador o móvil." },
          { label: "Sonido", text: "Diferencia tipos de alerta." },
          { label: "Multi-dispositivo", text: "Sincronización automática." },
          { label: "Modo Silencio", text: "Pausa fuera de horario." },
        ],
      },
      {
        title: "Email y Mensajería",
        tags: [
          "Resumen Semanal",
          "Alertas SMS",
          "Agenda Diaria",
          "Reportes PDF",
        ],
      },
    ],
  },

  {
    slug: "documentos",
    title: "Documentos",
    icon: "folder_shared",
    desc: "Gestión de archivos clínicos.",
    pageTitle: "Centro de Ayuda: Gestión de Documentos",
    heroTitle: "Gestión de Documentos",
    heroDescription:
      "Aprende a subir, organizar y compartir expedientes clínicos de forma segura.",
    quickTipTitle: "Documento Seguro",
    quickTipText: "Todos los archivos están cifrados de extremo a extremo.",
    sections: [
      {
        title: "Subir y Organizar Archivos",
        description: "Gestiona radiografías, resultados y recetas digitales.",
        tags: ["PDF / JPG / PNG", "Carga Masiva", "Filtro por Fecha"],
      },
      {
        title: "Firma y Validación",
        bullets: [
          {
            label: "Firma Electrónica",
            text: "Valida recetas con un solo clic.",
          },
          {
            label: "Cifrado HIPAA",
            text: "Cumple normativas internacionales.",
          },
          {
            label: "Compartir Seguro",
            text: "Envía documentos protegidos.",
          },
        ],
      },
      {
        title: "Preguntas Frecuentes",
        items: [
          "¿Tamaño máximo de archivo?",
          "¿Cómo recuperar archivos?",
          "¿Exportar historial?",
        ],
      },
    ],
  },

  {
    slug: "pacientes",
    title: "Pacientes",
    icon: "group",
    desc: "Gestión de pacientes.",
    pageTitle: "Gestión de Pacientes / Ayuda",
    heroTitle: "Gestión de Pacientes",
    heroDescription:
      "Administra tu base de datos de pacientes de forma eficiente.",
    quickTipTitle: "Consejo Rápido",
    quickTipText: "Centraliza expedientes para reducir tiempos de consulta.",
    sections: [
      {
        title: "Alta de Pacientes",
        items: ["Registro paso a paso", "Importación masiva (CSV/Excel)"],
      },
      {
        title: "Seguimiento",
        bullets: [
          { label: "Recordatorios", text: "Automatiza avisos." },
          { label: "Evolución", text: "Monitorea progreso." },
          { label: "Alertas", text: "Configura avisos clínicos." },
        ],
      },
      {
        title: "Seguridad",
        tags: ["SSL", "AES-256", "Multi-Factor", "Backups"],
      },
    ],
  },

  {
    slug: "perfil",
    title: "Perfil",
    icon: "person",
    desc: "Configuración del perfil.",
    pageTitle: "Configuración de Perfil - HeiDoctor",
    heroTitle: "Configura tu Perfil",
    heroDescription: "Personaliza tu información profesional y preferencias.",
    quickTipTitle: "Consejo Rápido",
    quickTipText: "Mantén tu foto actualizada para generar confianza.",
    sections: [
      {
        title: "Datos Personales",
        items: [
          "Actualizar foto de perfil",
          "Modificar información clínica",
          "Gestión de formación",
        ],
      },
      {
        title: "Especialidades",
        items: ["Añadir especialidad", "Validación de títulos"],
      },
      {
        title: "Configuración de Cuenta",
        tags: ["Seguridad", "Notificaciones", "Idioma", "Privacidad"],
      },
    ],
  },

  {
    slug: "estadisticas",
    title: "Estadísticas",
    icon: "bar_chart",
    desc: "Análisis y métricas.",
    pageTitle: "Centro de Ayuda - Estadísticas",
    heroTitle: "Estadísticas",
    heroDescription: "Interpreta datos para mejorar rendimiento y atención.",
    quickTipTitle: "Centro de Recursos",
    quickTipText: "Explora guías para entender KPIs.",
    sections: [
      {
        title: "Métricas de Citas",
        bullets: [
          { label: "No-show", text: "Reporte de ausencias." },
          { label: "Comparativa", text: "Análisis mensual." },
          { label: "Mapa de calor", text: "Horas pico." },
        ],
      },
      {
        title: "Informes de Ingresos",
        items: ["Facturación anual", "Seguros"],
      },
      {
        title: "Demografía",
        description: "Distribución por edad, género y ubicación.",
      },
      {
        title: "Exportación",
        description: "Exporta datos a Excel o BI.",
      },
    ],
  },
];
