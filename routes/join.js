const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const supabase = require('../lib/supabase');

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage: storage,
  limits: {
    fileSize: 100 * 1024 // 100KB per file limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only JPEG, PNG and PDF files are allowed.'), false);
    }
  }
});

// GET /join - Render registration form
router.get('/join', (req, res) => {
  res.render('join', {
    title: 'RMAS - Join Us',
    layout: false
  });
});

// POST /apply - Handle form submission with file uploads
// Wrapper to get friendly errors from multer (e.g. file size limit)
function uploadFilesMiddleware(req, res, next) {
  upload.fields([
    { name: 'photo', maxCount: 1 },
    { name: 'documents', maxCount: 1 }
  ])(req, res, function (err) {
    if (err) {
      // Multer file size error
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.render('join', {
          title: 'RMAS - Join Us',
          layout: false,
          error: 'File too large. Images and PDFs must be under 100KB.'
        });
      }
      // Other multer errors
      return res.render('join', {
        title: 'RMAS - Join Us',
        layout: false,
        error: err.message || 'File upload error. Please try again.'
      });
    }
    next();
  });
}

router.post('/apply', uploadFilesMiddleware, async (req, res) => {
  try {
    console.log('=== Application Submission ===');
    console.log('Files received:', req.files ? Object.keys(req.files) : 'None');

    const formData = req.body;
    console.log('Form data received:', Object.keys(formData));

    // Upload photo to Supabase Storage
    let photoUrl = null;
    if (req.files['photo'] && req.files['photo'][0]) {
      const photoFile = req.files['photo'][0];
      const photoExt = path.extname(photoFile.originalname);
      const photoName = `${Date.now()}_photo${photoExt}`;

      console.log('Uploading photo to Supabase Storage...');
      const { data: photoData, error: photoError } = await supabase
        .storage
        .from('rmas-docs')
        .upload(`photos/${photoName}`, photoFile.buffer, {
          contentType: photoFile.mimetype
        });

      if (photoError) {
        console.error('Photo upload error:', photoError);
      } else {
        // Get public URL
        const { data: photoUrlData } = supabase
          .storage
          .from('rmas-docs')
          .getPublicUrl(`photos/${photoName}`);
        photoUrl = photoUrlData.publicUrl;
        console.log('Photo uploaded:', photoUrl);
      }
    }

    // Upload documents to Supabase Storage
    let docUrl = null;
    if (req.files['documents'] && req.files['documents'][0]) {
      const docFile = req.files['documents'][0];
      const docExt = path.extname(docFile.originalname);
      const docName = `${Date.now()}_documents${docExt}`;

      console.log('Uploading documents to Supabase Storage...');
      const { data: docData, error: docError } = await supabase
        .storage
        .from('rmas-docs')
        .upload(`documents/${docName}`, docFile.buffer, {
          contentType: docFile.mimetype
        });

      if (docError) {
        console.error('Document upload error:', docError);
      } else {
        // Get public URL
        const { data: docUrlData } = supabase
          .storage
          .from('rmas-docs')
          .getPublicUrl(`documents/${docName}`);
        docUrl = docUrlData.publicUrl;
        console.log('Documents uploaded:', docUrl);
      }
    }

    // Save application data to Supabase
    console.log('Saving application to database...');
    const applicationData = {
      full_name: formData.fullName,
      father_husband_name: formData.fatherName,
      dob: formData.dob,
      gender: formData.gender,
      blood_group: formData.bloodGroup,
      education: formData.education,
      occupation: formData.occupation,
      mobile: formData.mobile,
      email: formData.email,
      aadhaar: formData.aadhaar,
      state: formData.state,
      parmandal: formData.division,
      district: formData.district,
      block: formData.block,
      address_details: formData.address,
      pincode: formData.pincode,
      photo_url: photoUrl,
      docs_url: docUrl,
      status: 'pending'
    };

    const { data: application, error: appError } = await supabase
      .from('applications')
      .insert(applicationData)
      .select();

    if (appError) {
      console.error('Application save error:', appError);
      throw appError;
    }

    console.log('✓ Application submitted successfully!');
    console.log('Application ID:', application[0].id);

    // Render success page
    res.render('join', {
      title: 'RMAS - Application Submitted',
      layout: false,
      success: true,
      applicationId: application[0].id
    });

  } catch (error) {
    console.error('Application submission error:', error);

    // Render form with error
    res.render('join', {
      title: 'RMAS - Join Us',
      layout: false,
      error: 'There was an error submitting your application. Please try again.'
    });
  }
});

module.exports = router;
