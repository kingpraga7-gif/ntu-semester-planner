(function(){
  const venues=[];
  const add=(area,facility,address,capacity,options={})=>venues.push({id:`v${venues.length+1}`,area,facility,address,capacity,verified:options.verified!==false,aliases:options.aliases||[],note:options.note||'',mapQuery:options.mapQuery||`${facility}, ${area}, Nanyang Technological University, Singapore`,source:options.source||'NTU Facilities Booking System',sourceUrl:options.sourceUrl||''});
  const pad=n=>String(n).padStart(2,'0');

  [
    ['LT1','NS3-02-09 (Level 2, near N1)',502,['Von Lee Yong Miang Lecture Theatre']],
    ['TCT-LT','NS4-02-36 (Level 2, opposite Admin Building)',306,['Tan Chin Tuan Lecture Theatre','LT2']],
    ['LT3','NS4-02-32 (Level 2, near TCT-LT)',240],['LT4','NS4-02-34 (Level 2, beside TCT-LT)',240],
    ['LT5','NS2-02-07 (Level 2, near CEE)',240],['LT6','NS2-02-05 (Level 2, beside CEE)',240],
    ['LT7','NS1-02-03 (Level 2, beside CEE)',240],['LT8','NS1-02-01 (Level 2, near TCT-LT)',240],
    ['LT9','NS4-04-39 (Level 4, near SCSE)',122],['LT10','NS4-04-41 (Level 4, near SCSE)',122],
    ['LT11','NS2-04-15 (Level 4, between N1 and CEE)',122],['LT12','NS2-04-13 (Level 4, between N1 and CEE)',122],
    ['LT13','NS2-04-11 (Level 4, between N1 and CEE)',122],['LT14','NS2-04-09 (Level 4, between N1 and CEE)',122],
    ['LT15','NS1-04-07 (Level 4, beside CEE)',122],['LT16','NS1-04-05 (Level 4, near CEE)',122],
    ['LT17','NS1-04-03 (Level 4, near CEE)',122],['LT18','NS1-04-01 (Level 4, near CEE)',122],
    ['LT19','N2-B2A-01 (Basement 2, Block N2)',343],['LT19A','LT19A-01-01 (Level 1, near CEE)',577],
    ['LT1A','LT1A-01-01 (Level 1, opposite McDonald’s)',694],['LT20','N2-B2A-01 (Basement 2, Block N2)',343],
    ['LT2A','LT2A-01-01 (Level 1, near MAE)',602]
  ].forEach(([f,a,c,aliases])=>add('North Spine',f,a,c,{aliases}));
  [...Array(9)].map((_,i)=>i+1).concat([...Array(9)].map((_,i)=>i+15),[29,30,31,32,33,34,35,36,37]).flat().forEach(n=>{
    const room=n<=9?79+n-1:n<=23?93+n-15:22+n-29;
    add('North Spine',`TR+${n}`,`NS${n<=23?'4':'2'}-05-${room}`,36);
  });
  add('North Spine','TRX43','N2-B2A-05 (Basement 2, Block N2)',36,{aliases:['TR+43']});
  add('North Spine','TRX44','N2-B2A-06 (Basement 2, Block N2)',36,{aliases:['TR+44']});
  add('WKWSCI','LF-LT','WKWSCI-01-LT1, 31 Nanyang Link',219,{aliases:['CS-LT1','Lee Foundation Lecture Theatre'],mapQuery:'Wee Kim Wee School of Communication and Information, 31 Nanyang Link, Singapore 637718',source:'NTU Facilities Booking System',sourceUrl:'https://wis.ntu.edu.sg/pls/webexe88/FBSDOCU.FBSLOCATN'});
  add('WKWSCI','CS-TR+7','CS-02-18, WKWSCI',30,{aliases:['CS TR+7'],mapQuery:'Wee Kim Wee School of Communication and Information, 31 Nanyang Link, Singapore 637718',source:'NTU Facilities Booking System',sourceUrl:'https://wis.ntu.edu.sg/pls/webexe88/FBSDOCU.FBSLOCATN'});
  add('WKWSCI','CS-TR+8','CS-02-21, WKWSCI',36,{aliases:['CS TR+8'],mapQuery:'Wee Kim Wee School of Communication and Information, 31 Nanyang Link, Singapore 637718',source:'NTU Facilities Booking System',sourceUrl:'https://wis.ntu.edu.sg/pls/webexe88/FBSDOCU.FBSLOCATN'});
  add('WKWSCI','CS-TR+9','CS-03-31, WKWSCI',24,{aliases:['CS TR+9'],mapQuery:'Wee Kim Wee School of Communication and Information, 31 Nanyang Link, Singapore 637718',source:'NTU Facilities Booking System',sourceUrl:'https://wis.ntu.edu.sg/pls/webexe88/FBSDOCU.FBSLOCATN'});
  add('WKWSCI','MEDIA C-L','WKWSCI, 31 Nanyang Link (exact room not published)',null,{aliases:['MEDIA CL','Media Collaboration Lab'],verified:false,note:'The current NTU WISH timetable identifies this venue as MEDIA C-L. NTU confirms the WKWSCI building address, but an exact room record was not found in the public facilities list. Check the WKWSCI directory on arrival.',mapQuery:'Wee Kim Wee School of Communication and Information, 31 Nanyang Link, Singapore 637718',source:'NTU WISH timetable and WKWSCI contact page; exact room pending verification',sourceUrl:'https://www.ntu.edu.sg/wkwsci/about-us/contact-us'});

  [
    ['LHS-LT','LHS-01-04, The Hive',111,['LHS LT']],['LT22','SS2-B2-07 (Basement 2, near LKC-LT)',350],
    ['LT23','SS2-B2-05 (Basement 2, near LKC-LT)',350],['LT24','SS1-B2-03 (Basement 2, beside S2)',350],
    ['LT25','SS1-B2-01 (Basement 2, beside S1)',350],['LT26','SS4-B2-33 (Basement 2, beside S4)',406],
    ['LT27','SS4-B2-31 (Basement 2, beside S3)',406],['LT28','SS2-B1-17 (Basement 1, near S2)',254],
    ['LT29','SS2-B1-16 (Basement 1, beside S2)',254],['LKC-LT','SS3-B2-10 (Basement 2, above Canteen B)',1010,['LKC LT','Lee Kong Chian Lecture Theatre']]
  ].forEach(([f,a,c,aliases])=>add('South Spine',f,a,c,{aliases,mapQuery:f==='LKC-LT'?'Lee Kong Chian Lecture Theatre, NTU, Singapore':undefined}));
  const southRooms={61:'SS1-B1-07',62:'SS1-B1-06',63:'SS1-B1-05',64:'SS1-B1-04',65:'SS1-B1-03',66:'SS1-B1-02',67:'SS1-B1-01',68:'SS1-B1-14',69:'SS1-B1-13',77:'SS4-B1-34',78:'SS4-B1-33',79:'SS4-B1-32',80:'SS4-B1-31',87:'SS4-B1-30',88:'SS2-01-09',89:'SS2-01-10',90:'SS2-01-11',91:'SS2-01-12',92:'SS2-01-13',93:'SS2-01-14',94:'SS2-01-15',95:'SS2-01-16',96:'SS2-01-17',106:'SS4-01-40',107:'SS4-01-39',108:'SS4-01-38',109:'SS4-01-37',110:'SS4-01-36',111:'SS4-01-35',112:'SS4-01-34',113:'SS4-01-33',114:'SS4-01-32',151:'S4-B2C-36',152:'S4-B2C-38',153:'S4-B2C-39',154:'S4-B2C-41',159:'S4-B2C-46',160:'S4-B2C-48',165:'S4-B2C-53',166:'S4-B2C-55'};
  Object.entries(southRooms).forEach(([n,a])=>add('South Spine',`TR+${n}`,a,[151,152,153,154,159,160,165,166,87].includes(+n)?30:36));
  add('South Spine','TR102','SS1-01-02',75,{aliases:['TR+102']});add('South Spine','TR103','SS1-01-01',75,{aliases:['TR+103']});

  for(let n=1;n<=56;n++){
    let address;if(n===1)address='LHS-B5-03';else if(n<=12)address=`LHS-B4-${pad(n-1)}`;else if(n<=23)address=`LHS-B3-${pad(n-12)}`;else if(n<=34)address=`LHS-B2-${pad(n-23)}`;else if(n<=45)address=`LHS-B1-${pad(n-34)}`;else if(n===46)address='LHS-01-05';else if(n<=54)address=`LHS-02-${pad(n-46)}`;else address=`LHS-03-${pad(n-54)}`;
    add('The Hive',`LHS-TR+${n}`,`${address}, The Hive`,[12,23].includes(n)?24:[47,49,52,53,56].includes(n)?60:[4,7,24,27,28,29,30,31,32,33,35,36,37,38,39,40,41,42,43,44,48,50,51,55].includes(n)?36:30,{aliases:[`Tutorial Room +${n} The Hive`,`TR+${n} The Hive`],mapQuery:'The Hive, Nanyang Technological University, Singapore'});
  }
  for(let n=1;n<=56;n++){
    const address=n<=12?`LHN-B2-${pad(n)}`:n<=34?`LHN-L1-${pad(n-12)}`:`LHN-L2-${pad(n-34)}`;
    add('The Arc',`LHN-TR+${pad(n)}`,address,[4,30,52].includes(n)?60:[12].includes(n)?66:[14,15,36,37].includes(n)?72:[22,23,24,25,26,27,28,29,32,33,34,44,45,46,47,48,49,50,51,54,55,56].includes(n)?30:36,{aliases:[`LHN-TR+${n}`,`Tutorial Room +${n} The Arc`,`TR+${n} The Arc`],mapQuery:'The Arc, Nanyang Technological University, Singapore'});
  }
  add('The Arc','LHN-LT','LHN-B1-15',108,{aliases:['The Arc Lecture Theatre'],mapQuery:'The Arc, Nanyang Technological University, Singapore'});

  const absLT={1:'ABS-01-LT1',2:'ABS-02-LT2',3:'ABS-02-LT3',4:'ABS-02-LT4',6:'ABS-02-LT6',7:'ABS-03-LT7',8:'ABS-03-LT8',9:'ABS-03-LT9',10:'ABS-03-LT10'};
  Object.entries(absLT).forEach(([n,a])=>add('NBS',`ABS LT${n}`,a,[6,10].includes(+n)?120:80,{aliases:[`ABS-LT${n}`,`LT${n} Gaia`],mapQuery:'Gaia, Nanyang Technological University, Singapore'}));
  for(let n=1;n<=8;n++)add('NBS',`S4-CL${n}`,`S4-B1${n<=4?'B':'C'}-${[22,23,24,25,38,39,40,41][n-1]}`,25,{aliases:[`Communication Lab ${n}`],mapQuery:'Nanyang Business School, NTU, Singapore'});

  const addRows=(area,rows,sourceUrl,mapQuery)=>rows.forEach(([facility,address,capacity,aliases])=>add(area,facility,address,capacity,{aliases:aliases||[],mapQuery,source:'NTU Schools Facilities Booking System',sourceUrl}));

  const spmsSource='https://wis.ntu.edu.sg/pls/webexe88/LADOCU.FBSLOCATN?w_sch=SPMS';
  addRows('SPMS',[
    ['COMP LAB 1','SPMS-MAS-03-02',75],['COMP LAB 2','SPMS-MAS-03-03',50],['COMP LAB 3','SPMS-MAS-03-04',50],
    ['SPMS-LT1','SPMS-04-07',264],['SPMS-LT2','SPMS-03-03',164],['SPMS-LT3','SPMS-03-02',164],['SPMS-LT4','SPMS-03-09',103],['SPMS-LT5','SPMS-03-08',103]
  ],spmsSource,'School of Physical and Mathematical Sciences, NTU, Singapore');
  const spmsTR={3:['SPMS-04-06',36],4:['SPMS-04-05',36],5:['SPMS-04-04',36],6:['SPMS-04-03',36],7:['SPMS-04-02',36],8:['SPMS-04-12',30],9:['SPMS-04-11',30],10:['SPMS-04-10',30],11:['SPMS-04-08',30],12:['SPMS-05-06',36],13:['SPMS-05-05',36],14:['SPMS-05-04',36],15:['SPMS-05-03',36],16:['SPMS-05-02',36],17:['SPMS-05-12',30],18:['SPMS-05-10',30],19:['SPMS-05-09',30],20:['SPMS-05-07',30]};
  Object.entries(spmsTR).forEach(([n,[address,capacity]])=>add('SPMS',`SPMS-TR+${n}`,address,capacity,{aliases:[`SPMS-TR${n}`,`SPMS TR ${n}`],mapQuery:'School of Physical and Mathematical Sciences, NTU, Singapore',source:'NTU SPMS Facilities Booking System',sourceUrl:spmsSource}));
  add('SPMS','SPMS-TR+1','SPMS-03-07',30,{aliases:['SPMS-TR1'],verified:false,note:'This exact room code comes from the supplied NTU room guide and the venue is used in the current WISH timetable, but it is absent from the current public SPMS booking list. Follow current signs.',mapQuery:'School of Physical and Mathematical Sciences, NTU, Singapore',source:'NTU WISH timetable and supplied room guide; current booking record pending',sourceUrl:spmsSource});
  add('SPMS','SPMS-TR+2','SPMS-03-06',30,{aliases:['SPMS-TR2'],verified:false,note:'This exact room code comes from the supplied NTU room guide and the venue is used in the current WISH timetable, but it is absent from the current public SPMS booking list. Follow current signs.',mapQuery:'School of Physical and Mathematical Sciences, NTU, Singapore',source:'NTU WISH timetable and supplied room guide; current booking record pending',sourceUrl:spmsSource});

  const nbsSource='https://wis.ntu.edu.sg/pls/webexe88/LADOCU.FBSLOCATN?w_sch=NBS';
  const absSeminar={1:['ABS-01-SR1',84],2:['ABS-01-SR2',84],3:['ABS-01-SR3',54],4:['ABS-02-SR4',60],5:['ABS-02-SR5',60],6:['ABS-02-SR6',60],7:['ABS-02-SR7',66],8:['ABS-02-SR8',48],9:['ABS-02-SR9',66],10:['ABS-02-SR10',48],11:['ABS-02-SR11',60],12:['ABS-02-SR12',60],13:['ABS-02-SR13',48],14:['ABS-03-SR14',54],15:['ABS-03-SR15',54]};
  Object.entries(absSeminar).forEach(([n,[address,capacity]])=>add('NBS',`ABS-SR${n}`,address,capacity,{aliases:[`ABS SR${n}`],mapQuery:'Gaia, Nanyang Technological University, Singapore',source:'NTU NBS Facilities Booking System',sourceUrl:nbsSource}));
  addRows('NBS',[
    ['ABS AUD','ABS-01-AUDI',190,['ABS AUDITORIUM']],['ABS COMR1','ABS-02-043',58],['ABS COMR2','ABS-03-030',58],
    ['CR1','S3-B4A-02',60,['NBS CR1']],['CR2','S3-B4A-03',60,['NBS CR2']],
    ['FTR','S4-B1B-14/16',50],['FTR1','S4-B1C-33',50],['FTR2','S4-B1C-35',50],['FTR3','S4-B1C-45/46',50],
    ['ITL-SA1','S4-B1C-29',50],['ITL-SA2','S4-B1C-31',50],['ITL-SA3','S4-B1B-17',50]
  ],nbsSource,'Nanyang Business School, NTU, Singapore');
  const s3Seminar={1:'S3-B3B-36',2:'S3-B3B-37',3:'S3-B3B-38',4:'S3-B3B-40',5:'S3-B3B-41',6:'S3-B3B-42',7:'S3-B4C-08',8:'S3-B4C-09',9:'S3-B4C-10',10:'S3-B4C-11'};
  Object.entries(s3Seminar).forEach(([n,address])=>add('NBS',`S3-SR${n}`,address,50,{mapQuery:'Nanyang Business School, NTU, Singapore',source:'NTU NBS Facilities Booking System',sourceUrl:nbsSource}));
  const s4Seminar={1:'S4-B2A-01',2:'S4-B2A-02',3:'S4-B2A-06',4:'S4-B2A-07',5:'S4-B2A-10',6:'S4-B2A-11',7:'S4-B2A-13',8:'S4-B2A-14',9:'S4-B2B-20',10:'S4-B2B-21',11:'S4-B2B-24',12:'S4-B2B-25',13:'S4-B2B-28',14:'S4-B2B-30',15:'S4-B2B-31',16:'S4-B2B-32',17:'S4-B2C-42',18:'S4-B2C-43',19:'S4-B2C-49',20:'S4-B2C-50',21:'S4-B1A-11',22:'S4-B1A-12',23:'S4-B1A-06',24:'S4-B1A-08'};
  Object.entries(s4Seminar).forEach(([n,address])=>add('NBS',`S4-SR${n}`,address,50,{mapQuery:'Nanyang Business School, NTU, Singapore',source:'NTU NBS Facilities Booking System',sourceUrl:nbsSource}));

  const hssSource='https://wis.ntu.edu.sg/pls/webexe88/LADOCU.FBSLOCATN?w_sch=HSS';
  addRows('HSS',[
    ['HSSAUDIT','HSS-B1-14',300,['SHSS Auditorium']],['CATILAB','HSS-02-39',29],['HSSCSTUDIO','HSS-B2-01',40],
    ['HSS-TR+1','HSS-B1-08',36],['HSS-TR+2','HSS-B1-07',36],['HSS-TR+5','HSS-B1-12',36],
    ['HSSCOMLAB5','HSS-01-10',30],['HSSCOMLAB6','HSS-02-41',30],
    ['HSSSEMRM3','HSS-B1-10',29],['HSSSEMRM4','HSS-B1-09',39],['HSSSEMRM6','HSS-01-04',40],['HSSSEMRM7','HSS-01-06',40],['HSSSEMRM8','HSS-01-09',40],['HSSSEMRM9','HSS-B1-11',55]
  ],hssSource,'School of Humanities and Social Sciences, NTU, Singapore');
  addRows('South Spine',[
    ['CSKL6','SS2-01-08',40],['CSKL7','SS2-01-07',40],['CSKL8','SS4-01-42',40],['CSKL9','SS4-01-41',40],
    ['CSKL10A','SS4-B1-35A',30],['CSKL10B','SS4-B1-35B',30],['CSKL11','SS4-B1-29',30],['CSKL12','SS4-B1-28',30],['CSKL15','SS4-B1-27',30],['CSKL16','SS4-B1-26',30],['CSKL17','SS4-B1-25',30],
    ['S3.2-ESR1','S3.2-B3-10',49],['S3.2-ESR2','S3.2-B3-09',49]
  ],hssSource,'South Spine, Nanyang Technological University, Singapore');

  addRows('ICC',[
    ['ICC-LAB1','EMB-05-19',210,['COLLAB 1','COLLAB1','ICC ColLAB 1']],['ICC-LAB2','EMB-05-21',174,['COLLAB 2','COLLAB2','ICC ColLAB 2']]
  ],'https://wis.ntu.edu.sg/pls/webexe88/FBSDOCU.FBSLOCATN','Experimental Medicine Building, NTU, Singapore');
  add('CCEB','CBE-LT','N1.2-B2-01',234,{aliases:['LT(SCBE)','SCBE LT'],mapQuery:'CCEB Nanyang Drive, 62 Nanyang Drive, Singapore 637459',source:'NTU CCEB event listing and supplied room guide',sourceUrl:'https://www.ntu.edu.sg/cceb/news-and-events/seminars-and-lecture-series/cceb-distinguished-speaker-lecture-series'});
  add('CCEB','BIE-TR+1','N1.3-B4M-02',30,{verified:false,note:'Exact room is taken from the supplied NTU room guide. Follow current CCEB signs if the building directory differs.',mapQuery:'CCEB Nanyang Drive, 62 Nanyang Drive, Singapore 637459',source:'Supplied NTU room guide; current booking record pending'});
  add('CCEB','BIE-TR+2','N1.3-B4M-04',36,{verified:false,note:'Exact room is taken from the supplied NTU room guide. Follow current CCEB signs if the building directory differs.',mapQuery:'CCEB Nanyang Drive, 62 Nanyang Drive, Singapore 637459',source:'Supplied NTU room guide; current booking record pending'});
  add('SBS','SBS-TR+5','SBS-01N-25',42,{verified:false,note:'The current WISH timetable confirms this venue is in use; the exact room code comes from the supplied NTU room guide.',mapQuery:'School of Biological Sciences, NTU, Singapore',source:'NTU WISH timetable and supplied room guide'});
  add('SBS','SBS-TR+6','SBS-01N-26',42,{verified:false,note:'The current WISH timetable confirms this venue is in use; the exact room code comes from the supplied NTU room guide.',mapQuery:'School of Biological Sciences, NTU, Singapore',source:'NTU WISH timetable and supplied room guide'});
  add('SBS','SBS-CR1','SBS-01N-33',288,{aliases:['SBS Classroom 1'],verified:false,note:'The current WISH timetable confirms this venue is in use; the exact room code comes from the supplied NTU room guide.',mapQuery:'School of Biological Sciences, NTU, Singapore',source:'NTU WISH timetable and supplied room guide'});
  add('ADM','ART-02-35','ADM Auditorium, ART-02-35',338,{aliases:['SADM Auditorium','ADM Auditorium'],mapQuery:'School of Art Design and Media, NTU, Singapore',source:'NTU ADM class schedule',sourceUrl:'https://www.ntu.edu.sg/docs/librariesprovider114/adm-information-pdf/undergraduates/undergradute-programmes-class-schedules/2023-2024/year-1/year-1-%28time-format%29-%281%29.pdf'});
  add('ADM','ART-B1-02A','AV Lecture Room B1.1A, ART-B1-02A',40,{aliases:['AV LR 1.1A'],mapQuery:'School of Art Design and Media, NTU, Singapore',source:'NTU ADM class schedule',sourceUrl:'https://www.ntu.edu.sg/docs/librariesprovider114/adm-information-pdf/undergraduates/undergradute-programmes-class-schedules/2022-2023/year-1/year-1-%28table-format%29.pdf'});
  add('ADM','ART-B1-02B','AV Lecture Room B1.1B, ART-B1-02B',40,{aliases:['AV LR 1.1B'],mapQuery:'School of Art Design and Media, NTU, Singapore',source:'NTU ADM class schedule',sourceUrl:'https://www.ntu.edu.sg/docs/librariesprovider114/adm-information-pdf/undergraduates/undergradute-programmes-class-schedules/2023-2024/year-1/year-1-%28table-format%29-%281%29.pdf'});

  [['South Spine','S2-B5C-02'],['South Spine','S2-B4A-04'],['South Spine','S2-B3A-06'],['South Spine','S2-B4C-17'],['South Spine','S2-B3B-08'],['South Spine','S2-B4A-02'],['South Spine','S2-B5A-01'],['South Spine','S2.2-B4-04'],['North Spine','N1.1-B5-01'],['North Spine','N1.1-B5-02'],['North Spine','N3.2-B2-01'],['North Spine','N3.2-01-34'],['North Spine','N3.2-B1-02'],['SBS','SBS-B1N-18'],['ADM','ART-01-02'],['ADM','ART-B1-05G']].forEach(([area,code])=>add(area,code,code,null,{mapQuery:`${code}, Nanyang Technological University, Singapore`,source:'Current NTU WISH class schedule',sourceUrl:'https://wish.wis.ntu.edu.sg/webexe/owa/aus_schedule.main'}));
  add('SCSE','SWLAB1','N4-01A-02',null,{aliases:['Software Lab 1'],mapQuery:'School of Computer Science and Engineering, NTU, Singapore',source:'NTU SCSE part-time orientation timetable',sourceUrl:'https://www.ntu.edu.sg/docs/librariesprovider118/ug/pt/ay2223-pt-orientation_c.pdf'});
  add('SCSE','HWLAB3','N4-B1A-05',null,{aliases:['Hardware Lab 3'],mapQuery:'School of Computer Science and Engineering, NTU, Singapore',source:'NTU SCSE part-time orientation timetable',sourceUrl:'https://www.ntu.edu.sg/docs/librariesprovider118/ug/pt/ay2223-pt-orientation_c.pdf'});
  [['SWLAB2','Software Lab 2'],['SWLAB3','Software Lab 3'],['HWLAB1','Hardware Lab 1']].forEach(([facility,label])=>add('SCSE',facility,'Block N4, exact room pending current directory confirmation',null,{aliases:[label],verified:false,note:'NTU WISH confirms this lab is in current use, but an exact public room record was not found. Use the SCSE building directory on arrival.',mapQuery:'School of Computer Science and Engineering, NTU, Singapore',source:'Current NTU WISH timetable; exact room pending verification',sourceUrl:'https://wish.wis.ntu.edu.sg/webexe/owa/aus_schedule.main'}));
  [['CBE-SR1','Seminar Room 1'],['CBE-SR2','Seminar Room 2'],['CBE-SR3','Seminar Room 3'],['CBE-CL2','Computer Lab 2']].forEach(([facility,label])=>add('CCEB',facility,'CCEB Nanyang Drive, Blocks N1.2/N1.3 (exact room pending)',null,{aliases:[label],verified:false,note:'The building is confirmed, but the exact room is not listed in the current public facilities record. Follow the CCEB directory on arrival.',mapQuery:'CCEB Nanyang Drive, 62 Nanyang Drive, Singapore 637459',source:'Current NTU WISH timetable and CCEB contact page; exact room pending verification',sourceUrl:'https://www.ntu.edu.sg/cceb/about-us/contact-information'}));
  [['SCI-EXSR','Executive Seminar Room'],['SCI-SR1','SCI Seminar Room 1'],['SCI-SR2','SCI Seminar Room 2']].forEach(([facility,label])=>add('WKWSCI',facility,'WKWSCI, 31 Nanyang Link (exact room pending)',null,{aliases:[label],verified:false,note:'NTU WISH confirms this WKWSCI venue is in use, but an exact current room record was not found. Check the school directory on arrival.',mapQuery:'Wee Kim Wee School of Communication and Information, 31 Nanyang Link, Singapore 637718',source:'Current NTU WISH timetable and WKWSCI contact page; exact room pending verification',sourceUrl:'https://www.ntu.edu.sg/wkwsci/about-us/contact-us'}));
  add('Research Techno Plaza','RTP 02-04G','Research Techno Plaza, Level 2, Room 04G',null,{mapQuery:'Research Techno Plaza, Nanyang Technological University, Singapore',source:'Current NTU WISH timetable',sourceUrl:'https://wish.wis.ntu.edu.sg/webexe/owa/aus_schedule.main'});  add('SCSE','HWLAB2','Block N4, Level 1 - follow current SCSE directory signs',null,{aliases:['Hardware Lab 2'],verified:false,note:'General building and level are known, but the exact official room code still needs verification.',mapQuery:'School of Computer Science and Engineering, NTU, Singapore',source:'NTU campus directory; exact room pending verification'});
  add('CCEB','BIE LAB','CCEB at Nanyang Drive, Blocks N1.2/N1.3 (exact lab not published)',null,{aliases:['BIOENGINEERING LAB'],verified:false,note:'The current NTU WISH timetable uses the general venue label BIE LAB. NTU confirms that Chemical Engineering and Biotechnology facilities are in Blocks N1.2 and N1.3, but the exact teaching lab was not identified in the public room list. Check your course notice and the CCEB directory before class.',mapQuery:'School of Chemistry Chemical Engineering and Biotechnology Nanyang Drive, 62 Nanyang Drive, Singapore 637459',source:'NTU WISH timetable and CCEB facilities page; exact lab pending verification',sourceUrl:'https://www.ntu.edu.sg/cceb/research/facilities-and-services/'});
  add('South Spine','S2-B5C-07','S2-B5C-07, South Spine',null,{aliases:['S2 B5C 07'],mapQuery:'South Spine, Nanyang Technological University, Singapore',source:'NTU WISH class schedule and EEE facility listing',sourceUrl:'https://wis.ntu.edu.sg/webexe/owa/FYP_EEE_STUDENT.show_project?p_proj_id=94398'});
  add('Research Techno Plaza','RTP 02-11B','Research Techno Plaza, Level 2, Room 11B',null,{aliases:['RTP02-11B','RTP-02-11B'],verified:false,note:'The official NTU directions confirm the Research Techno Plaza building, but the exact Room 11B entrance still needs an on-site photo or current directory confirmation.',mapQuery:'Research Techno Plaza, Nanyang Technological University, Singapore',source:'NTU Research Techno Plaza directions; exact room pending verification',sourceUrl:'https://www.ntu.edu.sg/ortds/contact-us/directions'});
  add('Online','ONLINE','Online class - no campus room',null,{aliases:['VIRTUAL'],mapQuery:'',source:'Timetable venue'});

  const official=window.NTU_OFFICIAL_VENUES;
  const codeKey=value=>String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  for(const room of official?.rooms||[]){
    const first=room.facility.split(/[ (]/)[0],aliases=[room.facility,...(/^(?:[A-Z]+(?:-[A-Z]+)*\+?\d+[A-Z]?|[A-Z]+-[A-Z]+)$/i.test(first)?[first]:[]),...[...room.facility.matchAll(/\(([^)]+)\)/g)].map(x=>x[1]).filter(x=>/^[A-Z0-9+.-]+$/i.test(x))];
    const keys=new Set(aliases.map(codeKey)),matched=venues.find(v=>keys.has(codeKey(v.facility))||v.aliases.some(a=>keys.has(codeKey(a))));
    const area=/THE HIVE/i.test(room.address)?'The Hive':room.area==='Sci Building'?'WKWSCI':room.area;
    if(matched){matched.address=room.address;matched.capacity=room.capacity;matched.verified=true;matched.aliases=[...new Set([...matched.aliases,...aliases])];matched.source='NTU Facilities Booking System · '+official.retrievedAt.slice(0,10);matched.sourceUrl=official.sourceUrl;}
    else add(area,room.facility,room.address,room.capacity,{aliases,source:'NTU Facilities Booking System · '+official.retrievedAt.slice(0,10),sourceUrl:official.sourceUrl});
  }
  window.NTU_VENUES=venues;
})();

