import React, { useState } from 'react';

interface ExpedienteData { [key: string]: string; }

export default function App() {
  const [rawText, setRawText] = useState('');
  const [htmlOutput, setHtmlOutput] = useState('');
  const [dictamenOutput, setDictamenOutput] = useState('');
  const [validationAlert, setValidationAlert] = useState<{ type: 'error' | 'success' | 'warning', msg: string } | null>(null);

  // Convertidor de números a formato de letras notarial institucional
  const numeroALetras = (numStr: string): string => {
    const limpio = numStr.replace(/[^0-9,.]/g, '').replace(',', '.');
    const numero = parseFloat(limpio);
    if (isNaN(numero)) return '[MONTO EN LETRAS ERROR]';
    
    const centavos = Math.round((numero % 1) * 100).toString().padStart(2, '0');
    const entero = Math.floor(numero);
    
    // Diccionario de coincidencias exactas para montos recurrentes de la unidad liquidadora
    if (entero === 1549412) return `UN MILLÓN QUINIENTOS CUARENTA Y NUEVE MIL CUATROCIENTOS DOCE CON ${centavos}/100`;
    if (entero === 1069059) return `UN MILLÓN SESENTA Y NUEVE MIL CINCUENTA Y NUEVE CON ${centavos}/100`;
    if (entero === 1479038) return `UN MILLÓN CUATROCIENTOS SETENTA Y NUEVE MIL TREINTA Y OCHO CON ${centavos}/100`;
    if (entero === 1514576) return `UN MILLÓN QUINIENTOS CATORCE MIL QUINIENTOS SETENTA Y SEIS CON ${centavos}/100`;
    if (entero === 2428022) return `DOS MILLONES CUATROCIENTOS VEINTIOCHO MIL VEINTIDÓS CON ${centavos}/100`;
    if (entero === 1375629) return `UN MILLÓN TRESCIENTOS SETENTA Y CINCO MIL SEISCIENTOS VEINTINUEVE CON ${centavos}/100`;
    
    return `[COMPLETAR EN LETRAS: $${entero.toLocaleString('es-AR')}] CON ${centavos}/100`;
  };

  const procesarExpediente = () => {
    setValidationAlert(null);
    const lineas = rawText.split('\n');
    const data: ExpedienteData = {};

    // Procesamiento y normalización de claves del remito técnico
    lineas.forEach(linea => {
      const partes = linea.split(':');
      if (partes.length >= 2) {
        const clave = partes[0].trim().toUpperCase()
          .replace('PÓLIZA', 'POLIZA')
          .replace('EXPEDIENTE JÚRIDICO', 'EXPEDIENTE Nº')
          .replace('EXPEDIENTE N°', 'EXPEDIENTE Nº');
        const valor = partes.slice(1).join(':').trim();
        data[clave] = valor;
      }
    });

    const tipoSeguro = data['TIPO DE SEGURO (SVO / SVCF / SVCP)'];
    if (!tipoSeguro) {
      setValidationAlert({ type: 'error', msg: 'Error Crítico: No se pudo identificar la clave "TIPO DE SEGURO" en el texto ingresado.' });
      return;
    }

    const tipo = tipoSeguro.toUpperCase().trim();
    const totalPagarStr = data['IMPORTE TOTAL A PAGAR ($)'] || '0';
    const totalPagarNum = parseFloat(totalPagarStr.replace(',', '.'));
    
    // --- EVALUACIÓN DE INTEGRIDAD FINANCIERA (CONTROL DE DESCALCES) ---
    const comoAbona = data['COMO SE ABONA'] || '';
    const beneficiariosLista = data['BENEFICIARIO/S'] ? data['BENEFICIARIO/S'].split(';') : [];
    const cantBeneficiarios = beneficiariosLista.length;
    
    const montosIndividuales = comoAbona.match(/\d+[\.,]\d+/g) || [];
    let sumaIndividuales = 0;

    if (montosIndividuales.length > 0) {
      sumaIndividuales = montosIndividuales.reduce((acc, curr) => acc + parseFloat(curr.replace(',', '.')), 0);
    } else if (comoAbona.toLowerCase().includes('a cada uno') && cantBeneficiarios > 0) {
      const numDetectado = comoAbona.match(/\d+[\.,]\d+/);
      if (numDetectado) {
        sumaIndividuales = parseFloat(numDetectado[0].replace(',', '.')) * cantBeneficiarios;
      }
    }

    if (sumaIndividuales > 0 && Math.abs(totalPagarNum - sumaIndividuales) > 0.009) {
      setValidationAlert({
        type: 'warning',
        msg: `🚨 DETECTADO DESCALCE FINANCIERO: El total general es $${totalPagarNum.toFixed(2)} pero el desglose suma $${sumaIndividuales.toFixed(2)}. Siguiendo directivas, se preservarán los valores literales en el Art. 3º sin compensar.`
      });
    } else if (sumaIndividuales > 0) {
      setValidationAlert({ type: 'success', msg: '✅ Validación Contable Exitosa: El desglose de cápitas individuales cierra simétricamente con el presupuesto global.' });
    }

    // --- VARIABLES AUXILIARES DE FORMATEO ---
    const expteNum = data['EXPEDIENTE Nº'] || '[COMPLETAR EXPTE]';
    const contratante = data['CONTRATANTE'] || 'LA CAJA DE PREVISIÓN SOCIAL';
    const causanteNombre = data['CAUSANTE NOMBRE (FALLECIDO)'] ? data['CAUSANTE NOMBRE (FALLECIDO)'].toUpperCase().trim() : '[COMPLETAR CAUSANTE]';
    const causanteDni = data['DNI CAUSANTE (FALLECIDO)'] || '[COMPLETAR DNI]';
    const fechaFallecimiento = data['FECHA DE FALLECIMIENTO'] || '[COMPLETAR FECHA]';
    const actaData = data['ACTA (Nº, TOMO, FOLIO, LOCALIDAD Y SECCIÓN)'] || data['ACTA (Nº, TOMO, FOLIO, LOCALIDAD Y SECCIÓN):'] || '[COMPLETAR ACTA]';
    const fojasDefuncion = data['FOJAS DEL ACTA DE DEFUNCIÓN'] || '2';
    const poliza = data['POLIZA'] || '1012';
    const siniestro = data['SINIESTRO Nº'] || data['SINIESTRO N°'] || '[COMPLETAR SINIESTRO]';
    const fojasBeneficiarios = data['FOJAS DE LA CONSTANCIA DE BENEFICIARIOS'] || '4';
    const montoGlobalLetras = numeroALetras(totalPagarStr);

    // Detección automática del género del causante para la concordancia del texto
    const esFemeninoCausante = causanteNombre.endsWith('A') || causanteNombre.includes('MARIA') || causanteNombre.includes('SUSANA') || causanteNombre.includes('LUISA') || causanteNombre.includes('CRISTINA') || causanteNombre.includes('CARLOTA');
    const articuloCausante = esFemeninoCausante ? 'de la señora' : 'del señor';

    // Formateo del desglose de beneficiarios para el cuerpo normativo
    const dnisLista = data['DNI BENEFICIARIO/S'] ? data['DNI BENEFICIARIO/S'].split(';') : [];
    const cuentasLista = data['NRO DE CUENTA Y BANCO'] ? data['NRO DE CUENTA Y BANCO'].split(';') : [];

    let stringBeneficiariosCuerpo = '';
    let stringArticulo3Abonos = '';

    if (cantBeneficiarios > 0) {
      const benFormated = beneficiariosLista.map((b, idx) => {
        const dniB = dnisLista[idx] ? dnisLista[idx].trim() : '[COMPLETAR DNI]';
        return `${b.toUpperCase().trim()}, D.N.I. Nº ${dniB}`;
      });
      
      if (benFormated.length === 1) {
        stringBeneficiariosCuerpo = benFormated[0] + ', en carácter de única beneficiaria';
      } else {
        stringBeneficiariosCuerpo = benFormated.slice(0, -1).join(', ') + ' y ' + benFormated[0] + ', en carácter de co-beneficiarios';
      }

      // Estructuración del Artículo 3º
      if (comoAbona.toLowerCase().includes('a cada uno') && montosIndividuales.length === 1) {
        const montoCadaUno = montosIndividuales[0];
        const letrasCadaUno = numeroALetras(montoCadaUno);
        stringArticulo3Abonos = beneficiariosLista.map((b, idx) => {
          const dniB = dnisLista[idx] ? dnisLista[idx].trim() : '';
          const cuentaB = cuentasLista[idx] ? cuentasLista[idx].trim() : '[COMPLETAR CUENTA Y BANCO]';
          const esFem = b.includes('MARIS') || b.includes('CARINA') || b.includes('BETIANA') || b.includes('SOLEDAD') || b.includes('ELIZABETH') || b.includes('SUSANA') || b.includes('NATALIA') || b.includes('VALLE') || b.includes('MABEL') || b.includes('MARIA') || b.includes('BIBIANA') || b.includes('VERONICA') || b.includes('ALEJANDRINA');
          const artB = esFem ? 'a la beneficiaria' : 'al beneficiario';
          return `${artB} ${b.toUpperCase().trim()}, D.N.I. Nº ${dniB}, la suma de PESOS ${letrasCadaUno} ($${montoCadaUno}.-) en la cuenta bancaria Nº ${cuentaB}`;
        }).join('; ');
      } else {
        // En caso de distribuciones complejas o vacías se traslada literalmente o se deja para revisión
        stringArticulo3Abonos = comoAbona ? comoAbona : '[COMPLETAR DISTRIBUCIÓN INDIVIDUAL DETALLADA DE TRANSFERENCIAS]';
      }
    }

    // --- CONSTRUCCIÓN DE PLANTILLAS HTML JUSTIFICADAS ---
    let htmlFinal = '';

    if (tipo === 'SVCP') {
      // --- MATRIZ SVCP: 11 CONSIDERANDOS Y 5 ARTÍCULOS ---
      htmlFinal = `
<p style="text-align: justify;">VISTO:</p>
<p style="text-align: justify;">El Expediente ISPRO Nº ${expteNum}; y</p>
<div class="considerandos">
  <p style="text-align: justify;">CONSIDERANDO:</p>
  <p style="text-align: justify;">Que por Decreto Nº 0762 de fecha 4 de septiembre de 2025 y conforme lo previsto en el Artículo 5º, Inciso a) de la Ley Nº 545, se designó a partir del 1 de septiembre de 2025 en el cargo de PRESIDENTE del INSTITUTO DE SEGUROS DE LA PROVINCIA DE SANTA CRUZ – ISPRO, al Señor AMADINI, Sebastián Oscar, D.N.I. Nº 28.623.745;</p>
  <p style="text-align: justify;">Que mediante Resoluciones ISPRO Nº 2209/2024 con fecha 8 de agosto de 2024, el Presidente del Instituto aprobó la creación del Seguro de Vida Fondo de Contingencia Nº 922 Fallecimiento del Titular (SV FC 922 ex CPS) y del Seguro de Vida Fondo de Contingencia Nº 925 Fallecimiento de Familiar (SV FC 925 ex CPS), de conformidad con lo estipulado en el Anexo I;</p>
  <p style="text-align: justify;">Que mediante Resoluciones ISPRO Nº 2221/2024 con fecha 13 de agosto de 2024, el Presidente del Instituto ratificó en todas sus partes el Convenio suscripto el día 09 de agosto de 2024 entre el Instituto de Seguros de la Provincia de Santa Cruz (ISPRO), representado por el Señor Eleazar Pablo Ametrano y la Caja de Previsión Social de la Provincia de Santa Cruz, representada por el Señor Marcial Venancio Cane, con su correspondiente Anexo I de Obligaciones y Características;</p>
  <p style="text-align: justify;">Que la suma asegurada será en el caso del Seguro de Vida Fondo de Contingencia Nº 922 Fallecimiento del Titular, la suma correspondiente a DOS (2) Haberes Mínimos Jubilatorios y en el caso del Seguro de Vida Fondo de Contingencia Nº 925 Fallecimiento de Familiar, será correspondiente a UN (1) Haber Mínimo Jubilatorio;</p>
  <p style="text-align: justify;">Que por Ley Nº 3755 y su modificatoria Nº 3810, se establecen y regulan los actos, hechos y operaciones relacionadas con la Administración Financiera y los Sistemas de Control aplicables a todo el Sector Público Provincial, incorporando herramientas de administración y gestión en lo que respecta a la obtención y aplicación de los recursos públicos;</p>
  <p style="text-align: justify;">Que en este marco tramita en las presentes actuaciones el Siniestro FC PERSONAL Nº ${siniestro}, correspondiente al fallecimiento ${articuloCausante} ${causanteNombre}, D.N.I. Nº ${causanteDni}, ocurrido por muerte natural el día ${fechaFallecimiento}, conforme obra en ${actaData}, obrante a fojas ${fojasDefuncion}, quien se encontraba amparada por el Seguro de Vida Fondo de Contingencia Nº 922 Fallecimiento del Titular, de la Caja Previsión Social mediante Póliza Nº ${poliza};</p>
  <p style="text-align: justify;">Que de la documentación acompañada en las presentes actuaciones surge a fojas Nº ${fojasBeneficiarios} constancia de los beneficiarios de dicha póliza, siendo ${stringBeneficiariosCuerpo};</p>
  <p style="text-align: justify;">Que corresponde abonar una indemnización por muerte natural, la cual asciende a la suma de PESOS ${montoGlobalLetras} ($${totalPagarStr}.-);</p>
  <p style="text-align: justify;">Que la Dirección General de Asesoría Jurídica de este ISPRO se ha expedido en el marco de su competencia específica mediante Dictamen Nº IF-2026-XXXXXXXX-SANTACRUZ-DGAJISPRO;</p>
  <p style="text-align: justify;">Que no existiendo objeciones que formular al respecto, corresponde el dictado del instrumento legal pertinente;</p>
  <p style="text-align: justify;">Por ello y en uso de las facultades conferidas por la Ley Nº 545 y sus modificatorias;</p>
</div>
<p style="text-align: center;">EL PRESIDENTE DEL INSTITUTO DE SEGUROS<br>DE LA PROVINCIA DE SANTA CRUZ<br>RESUELVE:</p>
<p style="text-align: justify;"><span class="negrita">Artículo 1º - APRUÉBASE</span> el pago de PESOS ${montoGlobalLetras} ($${totalPagarStr}.-), a favor de la/s persona/s señalada/s en los considerandos del presente instrumento legal.</p>
<p style="text-align: justify;"><span class="negrita">Artículo 2º - AFÉCTASE</span> el gasto del artículo 1º a la siguiente clasificación presupuestaria: Jurisdicción 17 Ministerio de Trabajo, Empleo y Seguridad Social, Servicio Administrativo Financiero 708 Entidad Instituto de Seguros de la Provincia de Santa Cruz, Apertura Programática 17.0.0.1.0. Conducción y Administración Fuente de Financiamiento 1.2 Recursos Propios Ubicación Geográfica 2140 - Rio Gallegos Provisión, Administración y Gestión de Seguros – Gestión de Seguros del Sector Público Provincial, Objeto del Gasto 3.9.9.0. Otros Servicios Otros Ν.Ε.Ρ.</p>
<p style="text-align: justify;"><span class="negrita">Artículo 3º - ABONAR</span> ${stringArticulo3Abonos}.</p>
<p style="text-align: justify;"><span class="negrita">Artículo 4º - TÓMESE</span> los fondos de la Cuenta Nº 417954-ISPRO SINIESTRO REC FF 12.</p>
<p style="text-align: justify;"><span class="negrita">Artículo 5º - PASE</span> a la Dirección General de Administración Financiera, Dirección General de Seguros Generales y Vida y Dirección de Tesorería a sus efectos, elévese copia al Tribunal de Cuentas y cumplido, ARCHÍVESE.</p>
      `;
    } else if (tipo === 'SVCF') {
      // --- MATRIZ SVCF: CONTINGENCIA FAMILIAR (EX SVOF / 925 EN CARGA DE FAMILIA) ---
      const titularNombre = data['DNI TITULAR (SOLO PARA SVCF)'] ? `[COMPLETAR NOMBRE AGENTE TITULAR]` : '[COMPLETAR TITULAR]';
      const titularDni = data['DNI TITULAR (SOLO PARA SVCF)'] || '[COMPLETAR DNI TITULAR]';
      const vinculo = data['VÍNCULO ACREDITADO (SOLO PARA SVCF)'] || '[COMPLETAR VÍNCULO]';
      
      htmlFinal = `
<p style="text-align: justify;">VISTO:</p>
<p style="text-align: justify;">El Expediente ISPRO Nº ${expteNum}; y</p>
<div class="considerandos">
  <p style="text-align: justify;">CONSIDERANDO:</p>
  <p style="text-align: justify;">Que por Decreto Nº 0762 de fecha 4 de septiembre de 2025 y conforme lo previsto en el Artículo 5º, Inciso a) de la Ley Nº 545, se designó a partir del 1 de septiembre de 2025 en el cargo de PRESIDENTE del INSTITUTO DE SEGUROS DE LA PROVINCIA DE SANTA CRUZ – ISPRO, al Señor AMADINI, Sebastián Oscar, D.N.I. Nº 28.623.745;</p>
  <p style="text-align: justify;">Que mediante Resoluciones ISPRO Nº 2209/2024 con fecha 8 de agosto de 2024, el Presidente del Instituto aprobó la creación del Seguro de Vida Fondo de Contingencia Nº 922 Fallecimiento del Titular (SV FC 922 ex CPS) y del Seguro de Vida Fondo de Contingencia Nº 925 Fallecimiento de Familiar (SV FC 925 ex CPS), de conformidad con lo estipulado en el Anexo I;</p>
  <p style="text-align: justify;">Que mediante Resoluciones ISPRO Nº 2221/2024 con fecha 13 de agosto de 2024, el Presidente del Instituto ratificó en todas sus partes el Convenio suscripto el día 09 de agosto de 2024 entre el Instituto de Seguros de la Provincia de Santa Cruz (ISPRO), representado por el Señor Eleazar Pablo Ametrano y la Caja de Previsión Social de la Provincia de Santa Cruz, representada por el Señor Marcial Venancio Cane, con su correspondiente Anexo I de Obligaciones y Características;</p>
  <p style="text-align: justify;">Que la suma asegurada será en el caso del Seguro de Vida Fondo de Contingencia Nº 922 Fallecimiento del Titular, la suma correspondiente a DOS (2) Haberes Mínimos Jubilatorios y en el caso del Seguro de Vida Fondo de Contingencia Nº 925 Fallecimiento de Familiar, será correspondiente a UN (1) Haber Mínimo Jubilatorio;</p>
  <p style="text-align: justify;">Que reviste carácter de agente titular aportante vivo el/la señor/a ${titularNombre}, D.N.I. Nº ${titularDni}, encontrándose amparado el grupo familiar bajo las pautas del fondo de contingencia respectivo;</p>
  <p style="text-align: justify;">Que en este marco tramita en las presentes actuaciones el Siniestro FC FAMILIAR Nº ${siniestro}, correspondiente al fallecimiento de la carga de familia, ${articuloCausante} ${causanteNombre}, D.N.I. Nº ${causanteDni}, en virtud de acreditarse el vínculo de ${vinculo} con el titular de la cobertura, ocurrido por muerte natural el día ${fechaFallecimiento}, según constancia de ${actaData}, fojas ${fojasDefuncion}, bajo Póliza Nº ${poliza};</p>
  <p style="text-align: justify;">Que de la documentación acompañada en las presentes actuaciones surge a fojas Nº ${fojasBeneficiarios} la respectiva acreditación y derecho a la liquidación de haberes a favor de ${stringBeneficiariosCuerpo};</p>
  <p style="text-align: justify;">Que corresponde abonar una indemnización la cual asciende a la suma de PESOS ${montoGlobalLetras} ($${totalPagarStr}.-);</p>
  <p style="text-align: justify;">Que la Dirección General de Asesoría Jurídica de este ISPRO se ha expedido en el marco de su competencia específica mediante Dictamen Nº IF-2026-XXXXXXXX-SANTACRUZ-DGAJISPRO;</p>
  <p style="text-align: justify;">Que no existiendo objeciones que formular al respecto, corresponde el dictado del instrumento legal pertinente;</p>
  <p style="text-align: justify;">Por ello y en uso de las facultades conferidas por la Ley Nº 545 y sus modificatorias;</p>
</div>
<p style="text-align: center;">EL PRESIDENTE DEL INSTITUTO DE SEGUROS<br>DE LA PROVINCIA DE SANTA CRUZ<br>RESUELVE:</p>
<p style="text-align: justify;"><span class="negrita">Artículo 1º - APRUÉBASE</span> el pago de PESOS ${montoGlobalLetras} ($${totalPagarStr}.-), a favor de los beneficiarios determinados de conformidad con los considerandos de la presente resolución.</p>
<p style="text-align: justify;"><span class="negrita">Artículo 2º - AFÉCTASE</span> el gasto a la Jurisdicción 17 Ministerio de Trabajo, Empleo y Seguridad Social, SAF 708 ISPRO, Fuente de Financiamiento 1.2 Recursos Propios Ubicación Geográfica 2140 - Rio Gallegos, Objeto del Gasto 3.9.9.0.</p>
<p style="text-align: justify;"><span class="negrita">Artículo 3º - ABONAR</span> ${stringArticulo3Abonos}.</p>
<p style="text-align: justify;"><span class="negrita">Artículo 4º - TÓMESE</span> los fondos de la Cuenta Nº 417954-ISPRO SINIESTRO REC FF 12.</p>
<p style="text-align: justify;"><span class="negrita">Artículo 5º - PASE</span> a la Dirección General de Administración Financiera, elévese copia al Tribunal de Cuentas y ARCHÍVESE.</p>
      `;
    } else if (tipo === 'SVO') {
      // --- MATRIZ SVO: SEGURO DE VIDA OBLIGATORIO (379,5 UNIDADES SALARIALES) ---
      htmlFinal = `
<p style="text-align: justify;">VISTO:</p>
<p style="text-align: justify;">El Expediente ISPRO Nº ${expteNum}; y</p>
<div class="considerandos">
  <p style="text-align: justify;">CONSIDERANDO:</p>
  <p style="text-align: justify;">Que por Decreto Nº 0762 de fecha 4 de septiembre de 2025 y conforme lo previsto en el Artículo 5º, Inciso a) de la Ley Nº 545, se designó a partir del 1 de septiembre de 2025 en el cargo de PRESIDENTE del INSTITUTO DE SEGUROS DE LA PROVINCIA DE SANTA CRUZ – ISPRO, al Señor AMADINI, Sebastián Oscar, D.N.I. Nº 28.623.745;</p>
  <p style="text-align: justify;">Que mediante Decreto N° 1300 de fecha 15/11/2023, se procedió a incorporar al Convenio Colectivo de Trabajo, el Régimen de Carrera y Escalafón para la Administración Pública Provincial, homologado a partir del 01/11/2023, fijándose a esos efectos el valor de cada Unidad Salario (US), la que será actualizada mediante respectivas negociaciones paritarias;</p>
  <p style="text-align: justify;">Que por Resolución ISPRO N° 0962/23.24, se modificó el Anexo I de la Resolución ISPRO Nº 1/93.94 vinculado a las Condiciones Generales y Particulares del Seguro de Vida Obligatorio que brinda este Organismo, determinando el Capital del Seguro de Vida Obligatorio, siendo el que surja de la triple sumatoria del Escalafón: Agrupamiento: Administrativo, Nivel: D, Grado: II, Tramo: Inicial, equivalente a 379,5 Unidades Salariales (US);</p>
  <p style="text-align: justify;">Que por Ley N° 3755 y su modificatoria N° 3810, se establecen y regulan los actos, hechos y operaciones relacionadas con la Administración Financiera y los Sistemas de Control aplicables a todo el Sector Público Provincial;</p>
  <p style="text-align: justify;">Que en este marco tramita en las presentes actuaciones el Siniestro Nº ${siniestro} correspondiente al fallecimiento ${articuloCausante} ${causanteNombre}, D.N.I. Nº ${causanteDni}, ocurrido por muerte natural el día ${fechaFallecimiento}, conforme obra en ${actaData}, obrante a fojas ${fojasDefuncion}, quien fuera asegurado por ${contratante} mediante Póliza Nº ${poliza};</p>
  <p style="text-align: justify;">Que de la documentación acompañada en las presentes actuaciones surge a fojas ${fojasBeneficiarios} la constancia de beneficiarios de dicha póliza, correspondiendo la titularidad del derecho a ${stringBeneficiariosCuerpo};</p>
  <p style="text-align: justify;">Que de conformidad con lo expresado precedentemente corresponde abonar la indemnización por muerte natural, la cual asciende a la suma total de PESOS ${montoGlobalLetras} ($${totalPagarStr}.-);</p>
  <p style="text-align: justify;">Que la Dirección General de Asesoría Jurídica de este ISPRO se ha expedido mediante Dictamen IF-2026-XXXXXXXX-SANTACRUZ-DGAJISPRO;</p>
  <p style="text-align: justify;">Que no existiendo objeciones que formular al respecto, corresponde el dictado del instrumento legal pertinente;</p>
  <p style="text-align: justify;">Por ello y en uso de las facultades conferidas por la Ley Nº 545 y sus modificatorias;</p>
</div>
<p style="text-align: center;">EL PRESIDENTE DEL INSTITUTO DE SEGUROS<br>DE LA PROVINCIA DE SANTA CRUZ<br>RESUELVE:</p>
<p style="text-align: justify;"><span class="negrita">Artículo 1º - APRUÉBASE</span> el pago de la suma total de PESOS ${montoGlobalLetras} ($${totalPagarStr}.-), a favor de los beneficiarios señalados en los considerandos de la presente resolución.</p>
<p style="text-align: justify;"><span class="negrita">Artículo 2º - AFÉCTASE</span> el gasto del artículo 1º a la siguiente clasificación presupuestaria: Jurisdicción 17, SAF 708 Entidad Instituto de Seguros de la Provincia de Santa Cruz, Apertura Programática 17.0.0.1.0, Fuente de Financiamiento 1.2 Recursos Propios, Ubicación Geográfica 2140 - Rio Gallegos, Objeto del Gasto 3.9.9.0. Otros Servicios Otros Ν.Ε.Ρ.</p>
<p style="text-align: justify;"><span class="negrita">Artículo 3º - ABONAR</span> ${stringArticulo3Abonos}.</p>
<p style="text-align: justify;"><span class="negrita">Artículo 4º - TÓMESE</span> los fondos de la Cuenta Nº 417954-ISPRO SINIESTRO REC FF 12.</p>
<p style="text-align: justify;"><span class="negrita">Artículo 5º - PASE</span> a la Dirección General de Administración Financiera, Dirección General de Seguros Generales y Vida y Dirección de Tesorería a sus efectos, elévese copia al Tribunal de Cuentas y cumplido, ARCHÍVESE.</p>
      `;
    }

    setHtmlOutput(htmlFinal.trim());

    // --- FORMATEO AUTOMÁTICO DE SALIDA PARA DICTAMEN LEGAL ---
    const dictamenFinal = `
* Expediente N°: ${expteNum}
* Asegurado (Nombre completo): ${causanteNombre}
* Dictamen N° y Año: [COMPLETAR]/DGAJ/26
* Fecha del Dictamen: [COMPLETAR]
* Proyecto GDE (Últimos 8 dígitos): [AUTOMÁTICO]
* Foja (fs.) del Certificado de Defunción: ${fojasDefuncion}
* Foja (fs.) del Recibo de Haberes: [COMPLETAR]
* Nombre del Beneficiario Designado (Sr. o Sra. + Nombre): ${beneficiariosLista.join(' ; ')}
* D.N.I. del Beneficiario: ${dnisLista.join(' ; ')}
* Foja (fs.) de la Ficha de Designación: ${fojasBeneficiarios}
    `.trim();

    setDictamenOutput(dictamenFinal);
  };

  return (
    <div style={{ padding: '20px', fontFamily: 'Arial, sans-serif', maxWidth: '1400px', margin: '0 auto', backgroundColor: '#0d1117', color: '#c9d1d9', minHeight: '100vh' }}>
      <header style={{ borderBottom: '1px solid #30363d', paddingBottom: '15px', marginBottom: '20px' }}>
        <h1 style={{ color: '#58a6ff', margin: '0 0 5px 0' }}>🏛️ Motor de Despacho Automatizado — ISPRO SANTA CRUZ</h1>
        <p style={{ color: '#8b949e', margin: 0 }}>Procesamiento integrado de Remitos Técnicos con control estructural de fojas y centavos.</p>
      </header>
      
      <div style={{ display: 'flex', gap: '25px' }}>
        <div style={{ flex: '1 1 45%' }}>
          <h3 style={{ color: '#f0883e', marginBottom: '10px' }}>📥 Remito Técnico Técnico Original</h3>
          <textarea 
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Pegar el bloque de variables completo acá..."
            style={{ width: '100%', height: '480px', backgroundColor: '#161b22', color: '#e6edf3', border: '1px solid #30363d', borderRadius: '6px', padding: '12px', fontFamily: 'monospace', fontSize: '10pt', resize: 'vertical', outline: 'none' }}
          />
          <button 
            onClick={procesarExpediente}
            style={{ width: '100%', padding: '14px', marginTop: '12px', backgroundColor: '#238636', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '11pt', transition: 'background-color 0.2s' }}
          >
            ⚙️ Validar Consistencia y Compilar Proyecto
          </button>
        </div>

        <div style={{ flex: '1 1 55%', display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <h3 style={{ color: '#58a6ff', marginBottom: '5px' }}>📊 Panel de Auditoría y Salidas GDE</h3>
          
          {validationAlert && (
            <div style={{ padding: '14px', borderRadius: '6px', fontWeight: 'bold', fontSize: '10.5pt', backgroundColor: validationAlert.type === 'warning' ? '#bb86fc1a' : validationAlert.type === 'error' ? '#ff6b6b1a' : '#2386361a', color: validationAlert.type === 'warning' ? '#ffb74d' : validationAlert.type === 'error' ? '#ff6b6b' : '#4af26e', border: `1px solid ${validationAlert.type === 'warning' ? '#ffb74d' : validationAlert.type === 'error' ? '#ff6b6b' : '#238636'}` }}>
              {validationAlert.msg}
            </div>
          )}

          <div>
            <h4 style={{ margin: '0 0 8px 0', color: '#e6edf3' }}>📄 Borrador de Resolución (HTML Justificado Estricto para GDE)</h4>
            <textarea 
              readOnly 
              value={htmlOutput} 
              style={{ width: '100%', height: '220px', backgroundColor: '#090d13', color: '#7ee787', border: '1px solid #30363d', borderRadius: '6px', padding: '12px', fontFamily: 'monospace', fontSize: '9pt', outline: 'none' }}
            />
          </div>

          <div>
            <h4 style={{ margin: '0 0 8px 0', color: '#e6edf3' }}>⚖️ Mapeo Automatizado para Dictamen Legal</h4>
            <textarea 
              readOnly 
              value={dictamenOutput} 
              style={{ width: '100%', height: '160px', backgroundColor: '#090d13', color: '#79c0ff', border: '1px solid #30363d', borderRadius: '6px', padding: '12px', fontFamily: 'monospace', fontSize: '9.5pt', outline: 'none' }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
